export type Difficulty = 'EASY' | 'MODERATE' | 'CHALLENGING';

export type AppSection =
  | 'landing'
  | 'feed'
  | 'modules'
  | 'tests'
  | 'progress'
  | 'ai-tutor';

export type ExperienceLevel = 'BEGINNER' | 'INTERMEDIATE' | 'EXPERIENCED';

export interface UserProfile {
  uid: string;
  displayName: string;
  role?: 'STUDENT' | 'ADMIN';
  experienceLevel?: ExperienceLevel;
  targetDays?: number;
  dailyMinutes?: number;
  streakDays?: number;
  lastStudyDate?: string;
  lastTopicId?: string;
  lastLessonId?: string;
  email?: string;
  photoURL?: string;
}

export interface Subject {
  id: string;
  title: string;
  description?: string;
  orderIndex: number;
}

export interface CourseModule {
  id: string;
  subjectId: string;
  title: string;
  description?: string;
  orderIndex: number;
}

export interface Topic {
  id: string;
  subjectId: string;
  moduleId: string;
  title: string;
  estimatedMinutes?: number;
  orderIndex: number;
  overview: string;
  keyPoints: string[];
  examWatchOut?: string;
}

export interface KnowledgeCheck {
  question: string;
  options: string[];
  correctIndices: number[];
  explanation: string;
}

export interface Lesson {
  id: string;
  topicId: string;
  moduleId: string;
  subjectId: string;
  title: string;
  level: 'FOUNDATIONAL' | 'INTERMEDIATE' | 'ADVANCED';
  orderIndex: number;
  summary: string;
  details?: string;
  workflowSteps?: string[];
  watchOut?: string;
  mappedRef?: string;
  knowledgeChecks?: KnowledgeCheck[];
}

export interface QuestionItem {
  id: string;
  topicId: string;
  moduleId: string;
  subjectId: string;
  subtopic: string;
  questionText: string;
  options: string[];
  selectCount: number;
  difficulty: Difficulty;
  hasOfficialExplanation?: boolean;
  needsReview?: boolean;
  sourceNote?: string;
}

export interface Flashcard {
  id: string;
  topicId: string;
  front: string;
  back: string;
  difficulty: Difficulty;
}

export interface AssessmentConfig {
  id: string;
  title: string;
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  topicId?: string;
  subjectId?: string;
  questionCount: number;
  timeLimitMinutes: number;
  description: string;
}

export interface ExamTopicBreakdown {
  topicId: string;
  total: number;
  correct: number;
  accuracyPercent: number;
}

export interface ExamAttemptRecord {
  id: string;
  userId: string;
  kind: 'MOCK_EXAM' | 'TOPIC_ASSESSMENT';
  assessmentId?: string;
  title?: string;
  totalQuestions: number;
  correctCount: number;
  accuracyPercent: number;
  durationSeconds?: number;
  topicBreakdown?: ExamTopicBreakdown[];
  recommendedTopicIds?: string[];
  createdAtMs?: number;
}

export interface QuestionAttemptRecord {
  id: string;
  userId: string;
  questionId: string;
  topicId: string;
  selectedIndex: number;
  isCorrect: boolean;
  mode?: string;
  createdAtMs?: number;
}

export interface BookmarkRecord {
  id: string;
  userId: string;
  itemType: 'QUESTION' | 'FLASHCARD' | 'LESSON';
  itemId: string;
  topicId?: string;
  state: 'BOOKMARKED' | 'FLAGGED' | 'REMEMBERED' | 'NEEDS_REVISION';
}

export interface LearningProgressRecord {
  id: string;
  userId: string;
  topicId: string;
  lessonId: string;
  completed: boolean;
  knowledgeCheckScore?: number;
}
