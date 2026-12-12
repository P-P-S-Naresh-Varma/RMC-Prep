# Security Specification & Payload-First TDD (`RMC Exam Accelerator`)

## 1. Data Invariants
1. **Strict Ownership on Student Data**: Every record in `exam_attempts`, `question_attempts`, `bookmarks`, `learning_progress`, `study_plans`, and `users/{uid}` belongs to a single verified `uid`. No student can read, list, update, or delete another student's records.
2. **No Self-Assigned Admin Roles**: A user creating `users/{uid}` MUST have `role == 'STUDENT'`, and cannot mutate `role` to `'ADMIN'`. Only existing admins (or the bootstrapped admin email `ppsnv.productive@gmail.com` with `email_verified == true`) can write to `admins/{uid}` or set admin roles.
3. **PII Isolation**: `email` and `photoURL` live exclusively in `users/{uid}/private/{docId}` (readable only by owner or admin), never in public documents.
4. **Answer Key Isolation**: Plaintext answer keys (`question_keys/{questionId}`) and raw ingested documents (`source_documents/{docId}`, `content_reviews/{reviewId}`) are strictly restricted to `isAdmin()`. Students only see `sealedAnswer` (AES-256-GCM server-encrypted ciphertext) on question documents, and mock exam / assessment scoring executes strictly server-side.
5. **Publication Gate**: Students can only read `subjects`, `modules`, `topics`, `lessons`, `original_questions`, `generated_questions`, `flashcards`, `assessments`, and `assessment_questions` where `status == 'PUBLISHED'`. Unpublished (`DRAFT`, `AI_GENERATED`, `PENDING_REVIEW`, `FLAGGED`, `ARCHIVED`) items remain invisible to non-admins.
6. **Temporal & Structural Integrity**: Document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), strings have explicit `.size()` bounds, timestamps enforce `request.time`, and updates use `affectedKeys().hasOnly(...)` with `isValid[Entity]()` wrapping every write.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Role Escalation on Registration**: Student attempts `setDoc(doc(db, 'users', uid), { uid, displayName: 'Attacker', role: 'ADMIN', createdAt: serverTimestamp(), updatedAt: serverTimestamp() })`.
2. **Role Escalation on Update**: Student attempts `updateDoc(doc(db, 'users', uid), { role: 'ADMIN', updatedAt: serverTimestamp() })`.
3. **Self-Admin Insertion**: Student attempts `setDoc(doc(db, 'admins', uid), { uid, email: 'attacker@example.com', createdAt: serverTimestamp() })`.
4. **Cross-User Progress Read**: Student A attempts `getDocs(collection(db, 'exam_attempts'))` without scoping `where('userId', '==', uidA)` or queries `where('userId', '==', uidB)`.
5. **Cross-User Attempt Injection**: Student A attempts `setDoc(doc(db, 'question_attempts', 'att_1'), { ..., userId: uidB })`.
6. **Shadow Ghost Field Injection**: Student attempts `setDoc(doc(db, 'bookmarks', 'bm_1'), { ..., isAdminOverride: true })`.
7. **ID Poisoning (1.5KB Document ID)**: Attacker attempts write to `/bookmarks/${'a'.repeat(1500)}`.
8. **Unverified Email Spoofing**: Unverified user (`email_verified: false`) with spoofed admin email attempts write to `/subjects/sub_1`.
9. **Student Reading Answer Keys**: Student attempts `getDoc(doc(db, 'question_keys', 'q_1'))` or `list` on `question_keys`.
10. **Student Reading Unpublished AI Draft**: Student queries `/generated_questions` with `status == 'AI_GENERATED'`.
11. **Student Creating Published Topic**: Student attempts `setDoc(doc(db, 'topics', 't_fake'), { ..., status: 'PUBLISHED' })`.
12. **Timestamp Forgery**: Student attempts `setDoc(doc(db, 'study_plans', 'sp_1'), { ..., createdAt: new Date(0) })`.
