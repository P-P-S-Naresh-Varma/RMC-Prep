import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  BookmarkRecord,
  ExamAttemptRecord,
  LearningProgressRecord,
  QuestionAttemptRecord,
  UserProfile,
} from './types';

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as UserProfile;
    let email: string | undefined;
    let photoURL: string | undefined;
    try {
      const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
      if (privSnap.exists()) {
        const priv = privSnap.data() as { email?: string; photoURL?: string };
        email = priv.email;
        photoURL = priv.photoURL;
      }
    } catch {
      // ignore if private profile not yet written
    }
    return { ...data, email, photoURL };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string | null;
}): Promise<UserProfile> {
  const { uid, displayName, email, photoURL } = params;
  const safeName = (displayName || email.split('@')[0] || 'Learner').slice(0, 100);
  const existing = await fetchUserProfile(uid);

  if (!existing) {
    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName: safeName,
        role: 'STUDENT',
        experienceLevel: 'BEGINNER',
        targetDays: 7,
        dailyMinutes: 45,
        streakDays: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
        uid,
        email: email.slice(0, 254),
        ...(photoURL ? { photoURL: photoURL.slice(0, 500) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
    return {
      uid,
      displayName: safeName,
      role: 'STUDENT',
      experienceLevel: 'BEGINNER',
      targetDays: 7,
      dailyMinutes: 45,
      streakDays: 0,
      email,
      photoURL: photoURL ?? undefined,
    };
  }

  return {
    ...existing,
    email: existing.email ?? email,
    photoURL: existing.photoURL ?? photoURL ?? undefined,
  };
}

export async function updateUserPreferences(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'experienceLevel'
      | 'targetDays'
      | 'dailyMinutes'
      | 'streakDays'
      | 'lastStudyDate'
      | 'lastTopicId'
      | 'lastLessonId'
    >
  >,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadUserTelemetry(uid: string) {
  try {
    const [progressSnap, attemptsSnap, examSnap, bookmarkSnap] = await Promise.all([
      getDocs(query(collection(db, 'learning_progress'), where('userId', '==', uid), limit(200))),
      getDocs(
        query(
          collection(db, 'question_attempts'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, 'exam_attempts'),
          where('userId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50),
        ),
      ),
      getDocs(query(collection(db, 'bookmarks'), where('userId', '==', uid), limit(200))),
    ]);

    return {
      learningProgress: progressSnap.docs.map((d) => d.data() as LearningProgressRecord),
      questionAttempts: attemptsSnap.docs.map((d) => ({
        ...(d.data() as QuestionAttemptRecord),
        createdAtMs: d.data().createdAt?.toMillis?.() ?? Date.now(),
      })),
      examAttempts: examSnap.docs.map((d) => ({
        ...(d.data() as ExamAttemptRecord),
        createdAtMs: d.data().createdAt?.toMillis?.() ?? Date.now(),
      })),
      bookmarks: bookmarkSnap.docs.map((d) => d.data() as BookmarkRecord),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'user_telemetry');
  }
}

export async function recordLessonCompletion(params: {
  userId: string;
  topicId: string;
  lessonId: string;
  completed: boolean;
  knowledgeCheckScore?: number;
}) {
  const id = sanitizeId(`${params.userId}_${params.lessonId}`);
  const ref = doc(db, 'learning_progress', id);
  let exists = false;
  try {
    const existing = await getDoc(ref);
    exists = existing.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `learning_progress/${id}`);
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        completed: params.completed,
        ...(typeof params.knowledgeCheckScore === 'number'
          ? { knowledgeCheckScore: params.knowledgeCheckScore }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        userId: params.userId,
        topicId: params.topicId,
        lessonId: params.lessonId,
        completed: params.completed,
        ...(typeof params.knowledgeCheckScore === 'number'
          ? { knowledgeCheckScore: params.knowledgeCheckScore }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await updateStreakAndResume(params.userId, params.topicId, params.lessonId);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `learning_progress/${id}`);
  }
}

export async function updateStreakAndResume(
  userId: string,
  topicId?: string,
  lessonId?: string,
) {
  try {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const data = snap.data() as UserProfile;
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

    let streak = data.streakDays ?? 0;
    if (data.lastStudyDate === today) {
      // unchanged
    } else if (data.lastStudyDate === yesterday) {
      streak += 1;
    } else {
      streak = 1;
    }

    await updateDoc(userRef, {
      streakDays: streak,
      lastStudyDate: today,
      ...(topicId ? { lastTopicId: topicId } : {}),
      ...(lessonId ? { lastLessonId: lessonId } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking streak update
  }
}

export async function saveQuestionAttempt(params: {
  userId: string;
  questionId: string;
  topicId: string;
  selectedIndex: number;
  isCorrect: boolean;
  mode: string;
}): Promise<QuestionAttemptRecord> {
  const id = sanitizeId(
    `qa_${params.userId.slice(0, 12)}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  );
  // Deployed firestore.rules enforces 0 <= selectedIndex <= 10
  const boundedIndex = Math.min(10, Math.max(0, Math.trunc(params.selectedIndex)));
  try {
    await setDoc(doc(db, 'question_attempts', id), {
      id,
      userId: params.userId,
      questionId: params.questionId,
      topicId: params.topicId,
      selectedIndex: boundedIndex,
      isCorrect: params.isCorrect,
      mode: params.mode.slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateStreakAndResume(params.userId, params.topicId);
    return {
      id,
      userId: params.userId,
      questionId: params.questionId,
      topicId: params.topicId,
      selectedIndex: boundedIndex,
      isCorrect: params.isCorrect,
      mode: params.mode,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `question_attempts/${id}`);
  }
}

export async function saveExamAttempt(
  attempt: Omit<ExamAttemptRecord, 'id' | 'createdAtMs'>,
): Promise<ExamAttemptRecord> {
  const id = sanitizeId(`ex_${attempt.userId.slice(0, 12)}_${Date.now()}`);
  const boundedAttempt = {
    ...attempt,
    ...(attempt.title ? { title: attempt.title.slice(0, 200) } : {}),
    ...(attempt.topicBreakdown ? { topicBreakdown: attempt.topicBreakdown.slice(0, 50) } : {}),
    ...(attempt.recommendedTopicIds
      ? { recommendedTopicIds: attempt.recommendedTopicIds.slice(0, 20) }
      : {}),
  };
  try {
    await setDoc(doc(db, 'exam_attempts', id), {
      ...boundedAttempt,
      id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateStreakAndResume(attempt.userId);
    return {
      ...boundedAttempt,
      id,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `exam_attempts/${id}`);
  }
}

export async function setBookmarkState(params: {
  userId: string;
  itemType: 'QUESTION' | 'FLASHCARD' | 'LESSON';
  itemId: string;
  topicId?: string;
  state: 'BOOKMARKED' | 'FLAGGED' | 'REMEMBERED' | 'NEEDS_REVISION' | null;
}) {
  const id = sanitizeId(`${params.userId}_${params.itemType}_${params.itemId}`);
  const ref = doc(db, 'bookmarks', id);

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `bookmarks/${id}`);
  }

  try {
    if (!params.state) {
      if (exists) {
        await deleteDoc(ref);
      }
      return null;
    }
    if (exists) {
      await updateDoc(ref, {
        state: params.state,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        userId: params.userId,
        itemType: params.itemType,
        itemId: params.itemId,
        ...(params.topicId ? { topicId: params.topicId } : {}),
        state: params.state,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id,
      userId: params.userId,
      itemType: params.itemType,
      itemId: params.itemId,
      topicId: params.topicId,
      state: params.state,
    } as BookmarkRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bookmarks/${id}`);
  }
}
