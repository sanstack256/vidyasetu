import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award, BookOpen, Calculator, Camera, ChevronRight, Download, ExternalLink, Heart, Languages, Library, MessageSquare,
  Leaf, Moon, Play, Printer, QrCode, Search, ShieldCheck, Sparkles, Star, Sun,
  Upload, UserCheck, Volume2, WifiOff, X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { resetVidyaSetuState, useVidyaSetu } from './store/VidyaSetuContext.tsx';
import type { AppLanguage as Lang, AppRole as Role, AppSubject as Subject, ActivityType, Lesson, PendingUpload, VidyaSetuState } from './store/VidyaSetuContext.tsx';
import { apiClient, enqueueOutboxEvent, type OfficerOverview } from './services/apiClient.ts';
import {
  aiClient,
  checkAiStatus,
  getDemoSessionKey,
  setDemoSessionKey,
  type AiQuizQuestion,
  type AiUploadReview,
} from './services/aiClient.ts';
import {
  downscaleImageForScan,
  smartAiRouter,
  type ExecutionTier,
  type QaCluster,
  type RoutedIntent,
  type WordDefinition,
} from './services/smartAiRouter.ts';
import {
  autoPickOfflinePack,
  findDuplicateTitle,
  getRecommendedNext,
  recordSkillSignal,
} from './services/masteryEngine.ts';
import type { LibraryBook } from './data/libraryCatalog.ts';
import LibraryView from './components/LibraryView.tsx';
import SmartCommandBar from './components/SmartCommandBar.tsx';

const aiLabels = {
  en: {
    explainSimply: 'Explain Simply',
    generateQuiz: 'Generate 2-Question Quiz',
    cachedOffline: 'Cached offline',
    getAiHint: 'Get AI Hint',
    aiHelperPending: 'AI Helper · Pending teacher verification',
    draftWithAi: 'Draft Lesson with AI',
    topicPlaceholder: 'Enter a short lesson topic (e.g. Counting apples)...',
    generateDraft: 'Generate Draft',
    translateTo: 'Translate to',
    aiReview: 'AI Review',
    gradeFit: 'Reading Level Fit',
    safetyStatus: 'Safety Status',
    suggestion: 'Improvement Suggestion',
    generateClusterBrief: 'Generate Cluster Brief',
    clusterBriefTitle: 'AI Cluster Action Brief',
    aiSetup: 'AI Setup',
  },
  kn: {
    explainSimply: 'ಸರಳವಾಗಿ ವಿವರಿಸಿ',
    generateQuiz: '2-ಪ್ರಶ್ನೆ ಕ್ವಿಜ್ ರಚಿಸಿ',
    cachedOffline: 'ಆಫ್ಲೈನ್ ಸಂಗ್ರಹ',
    getAiHint: 'AI ಸುಳಿವು ಪಡೆಯಿರಿ',
    aiHelperPending: 'AI ಸಹಾಯಕ · ಶಿಕ್ಷಕರ ಪರಿಶೀಲನೆಗೆ ಬಾಕಿ',
    draftWithAi: 'AI ಜೊತೆ ಪಾಠ ರಚಿಸಿ',
    topicPlaceholder: 'ಪಾಠದ ವಿಷಯ ಬರೆಯಿರಿ (ಉದಾ: ಸೇಬುಗಳನ್ನು ಎಣಿಸಿ)...',
    generateDraft: 'ಪಾಠ ರಚಿಸಿ',
    translateTo: 'ಅನುವಾದಿಸಿ',
    aiReview: 'AI ಪರಿಶೀಲನೆ',
    gradeFit: 'ಓದುವ ಮಟ್ಟ',
    safetyStatus: 'ಸುರಕ್ಷತೆ',
    suggestion: 'ಸುಧಾರಣಾ ಸಲಹೆ',
    generateClusterBrief: 'ಕ್ಲಸ್ಟರ್ ಸಾರಾಂಶ ರಚಿಸಿ',
    clusterBriefTitle: 'AI ಕ್ಲಸ್ಟರ್ ಕ್ರಿಯಾ ಸಾರಾಂಶ',
    aiSetup: 'AI ಸೆಟಪ್',
  },
  hi: {
    explainSimply: 'सरल भाषा में समझाएँ',
    generateQuiz: '2-प्रश्न क्विज़ बनाएँ',
    cachedOffline: 'ऑफ़लाइन सहेजा गया',
    getAiHint: 'AI संकेत लें',
    aiHelperPending: 'AI सहायक · शिक्षक सत्यापन लंबित',
    draftWithAi: 'AI से पाठ तैयार करें',
    topicPlaceholder: 'पाठ का विषय लिखें (जैसे: सेब गिनना)...',
    generateDraft: 'पाठ बनाएँ',
    translateTo: 'अनुवाद करें',
    aiReview: 'AI समीक्षा',
    gradeFit: 'पठन स्तर',
    safetyStatus: 'सुरक्षा स्थिति',
    suggestion: 'सुधार सुझाव',
    generateClusterBrief: 'क्लस्टर संक्षिप्त बनाएँ',
    clusterBriefTitle: 'AI क्लस्टर कार्य संक्षिप्त',
    aiSetup: 'AI सेटअप',
  },
} as const;

const grades = [1, 2, 3, 4, 5];
const subjects: Subject[] = ['Mathematics', 'EVS', 'English', 'Kannada', 'Hindi'];

function gradeLabel(lang: Lang, grade: number) {
  const numeral = lang === 'kn' ? ['೦', '೧', '೨', '೩', '೪', '೫'][grade] : String(grade);
  return lang === 'kn' ? `ತರಗತಿ ${numeral}` : lang === 'hi' ? `कक्षा ${numeral}` : `Class ${numeral}`;
}

function subjectLabel(lang: Lang, subject: Subject) {
  const labels: Record<Lang, Record<Subject, string>> = {
    en: { Mathematics: 'Mathematics', EVS: 'EVS', English: 'English', Kannada: 'Kannada', Hindi: 'Hindi' },
    kn: { Mathematics: 'ಗಣಿತ', EVS: 'ಪರಿಸರ ಅಧ್ಯಯನ', English: 'ಇಂಗ್ಲಿಷ್', Kannada: 'ಕನ್ನಡ', Hindi: 'ಹಿಂದಿ' },
    hi: { Mathematics: 'गणित', EVS: 'पर्यावरण अध्ययन', English: 'अंग्रेज़ी', Kannada: 'कन्नड़', Hindi: 'हिन्दी' },
  };
  return labels[lang][subject];
}

const copy = {
  en: {
    learn: 'Learn', activities: 'Activities', vault: 'Offline Vault', qa: 'Q&A', admin: 'Admin',
    role: 'Demo view', student: 'Student', teacher: 'Teacher',
    schoolAdmin: 'School Admin', officer: 'Education Officer',
    title: 'Ready to learn?', subtitle: 'Choose a class and explore a lesson.',
    search: 'Search lessons, numbers, stories...',
    chooseGrade: 'Choose your class', chooseSubject: 'Subject', all: 'All',
    myVault: 'My Offline Vault', vaultSub: 'Saved on this device. Works without internet.',
    lessons: 'Learn with VidyaSetu', saved: 'Saved', save: 'Save Offline',
    open: 'Open lesson', listen: 'Listen', stop: 'Stop', html: 'Activity sheet',
    qr: 'QR notice card', stars: 'Stars', streak: 'Day streak',
    match: 'Tap to Match', math: 'Visual Math Lab', story: 'Story Reader',
    great: 'Great match!', tryAgain: 'Almost! Try again.',
    matchHint: 'Tap a left card, then tap its matching right card.',
    mathInstruction: 'Count the blocks or hop on the number line, then tap the answer!',
    nextRound: 'Next Set',
    showHint: 'Show visual hint', hideHint: 'Hide visual hint',
    selfCheck: 'Self-check quiz', next: 'Next', correct: 'Excellent! +1 star',
    correctAnswer: 'Well done! You earned a star.', tryAnotherNumber: 'Not quite! Show the visual hint.',
    nextProblem: 'Next Problem',
    upload: 'Upload lesson', approve: 'Approve', reject: 'Reject', teacherPick: 'Teacher Pick',
    pending: 'Pending approval', noSaved: 'No saved packs yet.',
    progress: 'Class progress', completion: 'Activity completion',
    askPrompt: 'What would you like to ask?', saveQuestion: 'Save question',
    teacherAnswered: 'Teacher answered', waitingReply: 'Waiting for reply', queuedOffline: 'Queued offline',
    allLanguages: 'All languages', smallest: 'Smallest (<100 KB)',
    continueTitle: 'Continue Learning', keepLearning: 'Keep learning',
    back: 'Back to lesson',
    offlineMode: 'Offline Mode', synced: 'Synced', resetDemo: 'Reset Demo Data',
    titleLabel: 'Lesson title', languageLabel: 'Language', activityType: 'Activity type',
    promptLabel: 'Activity prompt', contentLabel: 'Lesson / activity content', answerLabel: 'Correct answer',
    sampleFile: 'Use sample file', attachmentLabel: 'Attachment (optional, <5 MB)', chooseFileError: 'Choose a PDF, image, SVG, or text file',
    fileTooLarge: 'File must be smaller than 5 MB', noAttachment: 'No attachment', startAnother: 'Start another upload',
    continueButton: 'Continue', submitUpload: 'Submit upload', done: 'Done', backButton: 'Back',
    publishedDistrict: 'Published for the district', queuedUpload: 'Upload queued offline', submittedUpload: 'Upload submitted for school review',
    pendingUploads: 'Pending teacher uploads', noPendingUploads: 'No pending uploads.', featuredPicks: 'Featured Teacher Picks',
    verifyTeacher: 'Verify teacher', verifiedTeacher: 'Verified', lessonLanguageUsage: 'Lesson language usage',
    replyRequired: 'Write a reply before sending', replySent: 'Reply sent',
    districtOverview: 'DISTRICT OVERVIEW', schoolAdminConsole: 'SCHOOL ADMIN CONSOLE', districtProgress: 'District Progress',
    reviewAnalytics: 'Review & Analytics', activeLearners: 'Active learners', savedProgress: 'Based on saved learning activity',
    schoolsSynced: 'Schools synced', waitingConnection: 'Waiting for connection', connectedNetwork: 'Connected to demo network',
    districtPublish: 'District publish mode is ON', districtPublishDescription: 'New regional resources publish immediately.',
    queueApproval: 'Queue approval', queueRejection: 'Queue rejection',
    scanWithWifi: 'Scan while connected to school Wi-Fi. No mobile data needed.', printCard: 'Print card',
    remove: 'Remove', primaryEyebrow: 'VIDYASETU • PRIMARY', learningEyebrow: 'PRIMARY LEARNING',
    activitiesEyebrow: 'LEARN BY DOING', vaultEyebrow: 'OFFLINE FIRST', qaEyebrow: 'CLASSROOM COMMUNITY',
    lessonsCount: 'lessons', markPick: 'Mark Pick', footer: 'VidyaSetu • Offline-first learning',
    voiceFallback: 'Regional speech is unavailable; highlighting the text instead.',
    syncedToast: 'Synced with school server', offlineEnabled: 'Offline mode enabled',
    questionRequired: 'Write a question before saving', questionQueued: 'Question queued for sync', questionSaved: 'Question saved',
    removedOffline: 'Removed from offline vault', savedOffline: 'Saved for offline', resetDone: 'Demo data reset',
    starEarned: 'One star earned!', uploadDetailsRequired: 'Please complete the lesson details',
    attachmentTooLarge: 'Attachment must be smaller than 5 MB', enterTitle: 'Enter a lesson title first',
    completeActivity: 'Add the activity prompt, lesson text, and correct answer',
    uploadPublishedToast: 'Published for the district', uploadQueuedToast: 'Upload queued offline', uploadSubmittedToast: 'Submitted for school approval',
    introEyebrow: 'YOUR LEARNING SPACE', chooseLanguageSize: 'Lesson language & size',
    exploreSubjects: 'Explore subjects', classLessons: 'SAMPLE LESSONS', findLesson: 'Find a lesson',
    findLessonSub: 'Choose a small lesson to open, listen to or save.',
    continueClass: 'Class 2 · Mathematics', countMangoes: 'Count with mangoes',
    activitySubtitle: 'Two quick games. No downloads needed.', start: 'Start',
    onThisDevice: 'ON THIS DEVICE', offlineSavedSubtitle: 'Saved lessons work without mobile data.',
    offlineSavedNotice: 'saved lessons on this device', offlineQuestionNotice: 'Offline mode · New questions wait for school Wi-Fi.',
    classroomHelp: 'CLASSROOM HELP', askQuestion: 'Ask a question',
    workspaceSubtitle: 'Create a small lesson for your classroom.',
    classSubject: 'Class', listBack: 'Back to subjects', openSavedLesson: 'Open saved lesson',
    audioNeedsVoice: 'Audio needs an installed voice.',
    gamePractice: 'Two quick games. No downloads needed.', tapMatchDescription: 'Find the word for each fruit.',
    mathDescription: 'Count mangoes and pick a number.', wordGame: 'WORD GAME', pictureColumn: 'PICTURES',
    wordColumn: 'WORDS', moreActivities: 'More activities', countChooseAnswer: 'CHOOSE YOUR ANSWER',
    matchStartHint: 'Listen to any picture before you choose.', wrongMatchHint: 'Not quite — Try again.',
    quizTryHint: 'Tap one answer. You can try again.',
    chooseMatch: 'selected — Now tap its matching word.', gameWon: 'You earned a star!',
  },
  kn: {
    learn: 'ಕಲಿಕೆ', activities: 'ಚಟುವಟಿಕೆ', vault: 'ಉಳಿಸಿದ ಪಾಠಗಳು', qa: 'ಪ್ರಶ್ನೋತ್ತರ', admin: 'ಆಡಳಿತ',
    role: 'ಡೆಮೊ ವೀಕ್ಷಣೆ', student: 'ವಿದ್ಯಾರ್ಥಿ', teacher: 'ಶಿಕ್ಷಕರು',
    schoolAdmin: 'ಶಾಲಾ ಮುಖ್ಯಸ್ಥ', officer: 'ಶಿಕ್ಷಣಾಧಿಕಾರಿ',
    title: 'ಕಲಿಯಲು ಸಿದ್ಧವೇ?', subtitle: 'ತರಗತಿಯನ್ನು ಆರಿಸಿ, ಪಾಠವನ್ನು ಅನ್ವೇಷಿಸಿ.',
    search: 'ಪಾಠ, ಸಂಖ್ಯೆಗಳು, ಕಥೆಗಳನ್ನು ಹುಡುಕಿ...',
    chooseGrade: 'ನಿಮ್ಮ ತರಗತಿ', chooseSubject: 'ವಿಷಯ', all: 'ಎಲ್ಲಾ',
    myVault: 'ನನ್ನ ಆಫ್ಲೈನ್ ಕೋಶ', vaultSub: 'ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆಯೂ ಓದಿ.',
    lessons: 'ವಿದ್ಯಾಸೇತು ಜೊತೆ ಕಲಿಯಿರಿ', saved: 'ಉಳಿಸಲಾಗಿದೆ', save: 'ಆಫ್ಲೈನ್ಗೆ ಉಳಿಸಿ',
    open: 'ಪಾಠ ತೆರೆಯಿರಿ', listen: 'ಕೇಳಿ', stop: 'ನಿಲ್ಲಿಸಿ', html: 'ಚಟುವಟಿಕೆ ಹಾಳೆ',
    qr: 'QR ನೋಟಿಸ್ ಕಾರ್ಡ್', stars: 'ನಕ್ಷತ್ರಗಳು', streak: 'ದಿನಗಳ ಸರಣಿ',
    match: 'ಜೋಡಿಸು', math: 'ಗಣಿತ ಪ್ರಯೋಗಾಲಯ', story: 'ಕಥೆ ಓದುಗ',
    matchHint: 'ಎಡ ಕಾರ್ಡ್ ಅನ್ನು ತಟ್ಟಿ, ನಂತರ ಸರಿಯಾದ ಬಲ ಕಾರ್ಡ್ ಅನ್ನು ತಟ್ಟಿ.',
    great: 'ಅದ್ಭುತ ಹೊಂದಾಣಿಕೆ!', tryAgain: 'ಸರಿ ಪ್ರಯತ್ನ! ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    mathInstruction: 'ಕಟ್ಟೆಗಳನ್ನು ಎಣಿಸಿ ಅಥವಾ ಸಂಖ್ಯಾ ಸಾಲಿನಲ್ಲಿ ಹಾರಿರಿ, ನಂತರ ಉತ್ತರ ತಟ್ಟಿ!',
    nextRound: 'ಮುಂದಿನ ಸೆಟ್',
    showHint: 'ಚಿತ್ರ ಸಹಾಯ ತೋರಿಸಿ', hideHint: 'ಚಿತ್ರ ಸಹಾಯ ಮುಚ್ಚಿ',
    selfCheck: 'ಸ್ವಯಂ ಪರಿಶೀಲನೆ', next: 'ಮುಂದೆ', correct: 'ಅದ್ಭುತ! +1 ನಕ್ಷತ್ರ',
    correctAnswer: 'ಅತ್ಯುತ್ತಮ! ಒಂದು ನಕ್ಷತ್ರ ಗಳಿಸಿದ್ದೀರಿ.', tryAnotherNumber: 'ಸರಿ ಅಲ್ಲ! ದೃಶ್ಯ ಸಹಾಯ ತೋರಿಸಿ.',
    nextProblem: 'ಮುಂದಿನ ಸಮಸ್ಯೆ',
    upload: 'ಪಾಠ ಅಪ್ಲೋಡ್', approve: 'ಅನುಮೋದಿಸಿ', reject: 'ತಿರಸ್ಕರಿಸಿ', teacherPick: 'ಶಿಕ್ಷಕರ पसंद',
    pending: 'ಅನುಮೋದನೆಗಾಗಿ ಉಳಿದಿದೆ', noSaved: 'ಈಗ ಯಾವುದೇ ಆಫ್ಲೈನ್ ಪ್ಯಾಕ್ ಇಲ್ಲ.',
    progress: 'ತರಗತಿ ಪ್ರಗತಿ', completion: 'ಚಟುವಟಿಕೆ ಪೂರ್ಣಗೊಳ್ಳುವಿಕೆ',
    askPrompt: 'ನೀವು ಏನು ಕೇಳಲು ಬಯಸುತ್ತೀರಿ?', saveQuestion: 'ಪ್ರಶ್ನೆ ಉಳಿಸಿ',
    teacherAnswered: 'ಶಿಕ್ಷಕರು ಉತ್ತರಿಸಿದ್ದಾರೆ', waitingReply: 'ಉತ್ತರಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ', queuedOffline: 'ಆಫ್ಲೈನ್‌ನಲ್ಲಿ ಸರದಿಯಲ್ಲಿದೆ',
    allLanguages: 'ಎಲ್ಲಾ ಭಾಷೆಗಳು', smallest: 'ಚಿಕ್ಕದು (<100 KB)',
    continueTitle: 'ಕಲಿಕೆಯನ್ನು ಮುಂದುವರಿಸಿ', keepLearning: 'ಕಲಿಕೆ ಮುಂದುವರಿಸಿ',
    back: 'ಪಾಠಕ್ಕೆ ಹಿಂತಿರುಗಿ',
    offlineMode: 'ಆಫ್ಲೈನ್ ಮೋಡ್', synced: 'ಸಿಂಕ್ ಆಗಿದೆ', resetDemo: 'ಡೆಮೊ ಡೇಟಾ ಮರುಹೊಂದಿಸಿ',
    titleLabel: 'ಪಾಠದ ಶೀರ್ಷಿಕೆ', languageLabel: 'ಭಾಷೆ', activityType: 'ಚಟುವಟಿಕೆ ಪ್ರಕಾರ',
    promptLabel: 'ಚಟುವಟಿಕೆ ಸೂಚನೆ', contentLabel: 'ಪಾಠ / ಚಟುವಟಿಕೆ ವಿಷಯ', answerLabel: 'ಸರಿಯಾದ ಉತ್ತರ',
    sampleFile: 'ಮಾದರಿ ಕಡತ ಬಳಸಿ', attachmentLabel: 'ಲಗತ್ತು (ಐಚ್ಛಿಕ, <5 MB)', chooseFileError: 'PDF, ಚಿತ್ರ, SVG ಅಥವಾ ಪಠ್ಯ ಕಡತ ಆಯ್ಕೆಮಾಡಿ',
    fileTooLarge: 'ಕಡತ 5 MB ಗಿಂತ ಚಿಕ್ಕದಾಗಿರಬೇಕು', noAttachment: 'ಲಗತ್ತು ಇಲ್ಲ', startAnother: 'ಮತ್ತೊಂದು ಅಪ್ಲೋಡ್ ಪ್ರಾರಂಭಿಸಿ',
    continueButton: 'ಮುಂದುವರಿಸಿ', submitUpload: 'ಅಪ್ಲೋಡ್ ಸಲ್ಲಿಸಿ', done: 'ಮುಗಿದಿದೆ', backButton: 'ಹಿಂದೆ',
    publishedDistrict: 'ಜಿಲ್ಲೆಗೆ ಪ್ರಕಟಿಸಲಾಗಿದೆ', queuedUpload: 'ಅಪ್ಲೋಡ್ ಆಫ್ಲೈನ್ ಸರದಿಯಲ್ಲಿದೆ', submittedUpload: 'ಶಾಲೆಯ ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
    pendingUploads: 'ಶಿಕ್ಷಕರ ಬಾಕಿ ಅಪ್ಲೋಡ್‌ಗಳು', noPendingUploads: 'ಬಾಕಿ ಅಪ್ಲೋಡ್‌ಗಳಿಲ್ಲ.', featuredPicks: 'ಶಿಕ್ಷಕರ ಆಯ್ಕೆಗಳು',
    verifyTeacher: 'ಶಿಕ್ಷಕರನ್ನು ಪರಿಶೀಲಿಸಿ', verifiedTeacher: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ', lessonLanguageUsage: 'ಪಾಠದ ಭಾಷಾ ಬಳಕೆ',
    replyRequired: 'ಕಳುಹಿಸುವ ಮೊದಲು ಉತ್ತರ ಬರೆಯಿರಿ', replySent: 'ಉತ್ತರ ಕಳುಹಿಸಲಾಗಿದೆ',
    districtOverview: 'ಜಿಲ್ಲಾ ಅವಲೋಕನ', schoolAdminConsole: 'ಶಾಲಾ ಆಡಳಿತ ಕನ್ಸೋಲ್', districtProgress: 'ಜಿಲ್ಲಾ ಪ್ರಗತಿ',
    reviewAnalytics: 'ಪರಿಶೀಲನೆ ಮತ್ತು ವಿಶ್ಲೇಷಣೆ', activeLearners: 'ಸಕ್ರಿಯ ವಿದ್ಯಾರ್ಥಿಗಳು', savedProgress: 'ಉಳಿಸಿದ ಕಲಿಕಾ ಚಟುವಟಿಕೆಯ ಆಧಾರದಲ್ಲಿ',
    schoolsSynced: 'ಸಿಂಕ್ ಆದ ಶಾಲೆಗಳು', waitingConnection: 'ಸಂಪರ್ಕಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ', connectedNetwork: 'ಡೆಮೊ ಜಾಲಕ್ಕೆ ಸಂಪರ್ಕಿಸಲಾಗಿದೆ',
    districtPublish: 'ಜಿಲ್ಲಾ ಪ್ರಕಟಣೆ ಮೋಡ್ ಸಕ್ರಿಯ', districtPublishDescription: 'ಹೊಸ ಪ್ರಾದೇಶಿಕ ಸಂಪನ್ಮೂಲಗಳು ತಕ್ಷಣ ಪ್ರಕಟವಾಗುತ್ತವೆ.',
    queueApproval: 'ಅನುಮೋದನೆ ಸರದಿಗೆ ಸೇರಿಸಿ', queueRejection: 'ನಿರಾಕರಣೆಯನ್ನು ಸರದಿಗೆ ಸೇರಿಸಿ',
    scanWithWifi: 'ಶಾಲೆಯ Wi-Fi ಗೆ ಸಂಪರ್ಕಿಸಿ ಸ್ಕ್ಯಾನ್ ಮಾಡಿ. ಮೊಬೈಲ್ ಡೇಟಾ ಬೇಡ.', printCard: 'ಕಾರ್ಡ್ ಮುದ್ರಿಸಿ',
    remove: 'ತೆಗೆದುಹಾಕಿ', primaryEyebrow: 'ವಿದ್ಯಾಸೇತು • ಪ್ರಾಥಮಿಕ', learningEyebrow: 'ಪ್ರಾಥಮಿಕ ಕಲಿಕೆ',
    activitiesEyebrow: 'ಮಾಡುತ್ತಾ ಕಲಿಯಿರಿ', vaultEyebrow: 'ಆಫ್ಲೈನ್ ಮೊದಲಿಗೆ', qaEyebrow: 'ತರಗತಿ ಸಮುದಾಯ',
    lessonsCount: 'ಪಾಠಗಳು', markPick: 'ಆಯ್ಕೆ ಎಂದು ಗುರುತಿಸಿ', footer: 'ವಿದ್ಯಾಸೇತು • ಆಫ್ಲೈನ್ ಕಲಿಕೆ',
    voiceFallback: 'ಪ್ರಾದೇಶಿಕ ಧ್ವನಿ ಲಭ್ಯವಿಲ್ಲ; ಪಠ್ಯವನ್ನು ಹೈಲೈಟ್ ಮಾಡಲಾಗಿದೆ.',
    syncedToast: 'ಶಾಲಾ ಸರ್ವರ್ ಜೊತೆ ಸಿಂಕ್ ಆಗಿದೆ', offlineEnabled: 'ಆಫ್ಲೈನ್ ಮೋಡ್ ಸಕ್ರಿಯವಾಗಿದೆ',
    questionRequired: 'ಉಳಿಸುವ ಮೊದಲು ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ', questionQueued: 'ಪ್ರಶ್ನೆ ಸಿಂಕ್‌ಗಾಗಿ ಸರದಿಯಲ್ಲಿದೆ', questionSaved: 'ಪ್ರಶ್ನೆ ಉಳಿಸಲಾಗಿದೆ',
    removedOffline: 'ಆಫ್ಲೈನ್ ಕೋಶದಿಂದ ತೆಗೆದುಹಾಕಲಾಗಿದೆ', savedOffline: 'ಆಫ್ಲೈನ್ಗಾಗಿ ಉಳಿಸಲಾಗಿದೆ', resetDone: 'ಡೆಮೊ ಡೇಟಾ ಮರುಹೊಂದಿಸಲಾಗಿದೆ',
    starEarned: 'ಒಂದು ನಕ್ಷತ್ರ ಗಳಿಸಿದ್ದೀರಿ!', uploadDetailsRequired: 'ಪಾಠದ ವಿವರಗಳನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ',
    attachmentTooLarge: 'ಲಗತ್ತು 5 MB ಗಿಂತ ಚಿಕ್ಕದಾಗಿರಬೇಕು', enterTitle: 'ಮೊದಲು ಪಾಠದ ಶೀರ್ಷಿಕೆ ಬರೆಯಿರಿ',
    completeActivity: 'ಚಟುವಟಿಕೆ ಸೂಚನೆ, ಪಾಠದ ಪಠ್ಯ ಮತ್ತು ಸರಿಯಾದ ಉತ್ತರ ಸೇರಿಸಿ',
    uploadPublishedToast: 'ಜಿಲ್ಲೆಗೆ ಪ್ರಕಟಿಸಲಾಗಿದೆ', uploadQueuedToast: 'ಅಪ್ಲೋಡ್ ಆಫ್ಲೈನ್ ಸರದಿಯಲ್ಲಿದೆ', uploadSubmittedToast: 'ಶಾಲೆಯ ಅನುಮೋದನೆಗೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
    introEyebrow: 'ನಿಮ್ಮ ಕಲಿಕಾ ಸ್ಥಳ', chooseLanguageSize: 'ಪಾಠದ ಭಾಷೆ ಮತ್ತು ಗಾತ್ರ',
    exploreSubjects: 'ವಿಷಯಗಳನ್ನು ಅನ್ವೇಷಿಸಿ', classLessons: 'ಮಾದರಿ ಪಾಠಗಳು', findLesson: 'ಪಾಠವನ್ನು ಹುಡುಕಿ',
    findLessonSub: 'ತೆರೆಯಲು, ಕೇಳಲು ಅಥವಾ ಉಳಿಸಲು ಒಂದು ಚಿಕ್ಕ ಪಾಠ ಆರಿಸಿ.',
    continueClass: 'ತರಗತಿ 2 · ಗಣಿತ', countMangoes: 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸಿ',
    activitySubtitle: 'ಎರಡು ಚಿಕ್ಕ ಆಟಗಳು. ಡೌನ್‌ಲೋಡ್ ಬೇಡ.', start: 'ಪ್ರಾರಂಭಿಸಿ',
    onThisDevice: 'ಈ ಸಾಧನದಲ್ಲಿ', offlineSavedSubtitle: 'ಉಳಿಸಿದ ಪಾಠಗಳನ್ನು ಮೊಬೈಲ್ ಡೇಟಾ ಇಲ್ಲದೆ ಓದಿ.',
    offlineSavedNotice: 'ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿದ ಪಾಠಗಳು', offlineQuestionNotice: 'ಆಫ್ಲೈನ್ ಮೋಡ್ · ಹೊಸ ಪ್ರಶ್ನೆಗಳು ಶಾಲೆಯ Wi-Fi ಗಾಗಿ ಕಾಯುತ್ತವೆ.',
    classroomHelp: 'ತರಗತಿ ಸಹಾಯ', askQuestion: 'ಪ್ರಶ್ನೆ ಕೇಳಿ',
    workspaceSubtitle: 'ನಿಮ್ಮ ತರಗತಿಗಾಗಿ ಚಿಕ್ಕ ಪಾಠ ರಚಿಸಿ.',
    classSubject: 'ತರಗತಿ', listBack: 'ವಿಷಯಗಳಿಗೆ ಹಿಂತಿರುಗಿ', openSavedLesson: 'ಉಳಿಸಿದ ಪಾಠ ತೆರೆಯಿರಿ',
    audioNeedsVoice: 'ಧ್ವನಿಗಾಗಿ ಸಾಧನದಲ್ಲಿ ಧ್ವನಿ ಪ್ಯಾಕ್ ಇರಬೇಕು.',
    gamePractice: 'ಎರಡು ಚಿಕ್ಕ ಆಟಗಳು. ಡೌನ್‌ಲೋಡ್ ಬೇಡ.', tapMatchDescription: 'ಪ್ರತಿ ಹಣ್ಣಿಗೆ ಸರಿಯಾದ ಪದ ಹುಡುಕಿ.',
    mathDescription: 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸಿ ಸಂಖ್ಯೆಯನ್ನು ಆರಿಸಿ.', wordGame: 'ಪದಗಳ ಆಟ', pictureColumn: 'ಚಿತ್ರಗಳು',
    wordColumn: 'ಪದಗಳು', moreActivities: 'ಹೆಚ್ಚಿನ ಚಟುವಟಿಕೆಗಳು', countChooseAnswer: 'ನಿಮ್ಮ ಉತ್ತರ ಆರಿಸಿ',
    matchStartHint: 'ಆರಿಸುವ ಮೊದಲು ಯಾವುದೇ ಚಿತ್ರವನ್ನು ಕೇಳಿ.', wrongMatchHint: 'ಸರಿಯಾಗಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    quizTryHint: 'ಒಂದು ಉತ್ತರ ತಟ್ಟಿ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಬಹುದು.',
    chooseMatch: 'ಆಯ್ಕೆಯಾಗಿದೆ — ಈಗ ಹೊಂದುವ ಪದವನ್ನು ತಟ್ಟಿ.', gameWon: 'ನೀವು ಒಂದು ನಕ್ಷತ್ರ ಗಳಿಸಿದ್ದೀರಿ!',
  },
  hi: {
    learn: 'सीखें', activities: 'गतिविधियाँ', vault: 'सहेजे पाठ', qa: 'सवाल-जवाब', admin: 'प्रशासन',
    role: 'डेमो दृश्य', student: 'छात्र', teacher: 'शिक्षक',
    schoolAdmin: 'विद्यालय प्रशासक', officer: 'शिक्षा अधिकारी',
    title: 'सीखने के लिए तैयार?', subtitle: 'कक्षा चुनें और पाठ देखें।',
    search: 'पाठ, अंक, कहानी खोजें...',
    chooseGrade: 'अपनी कक्षा चुनें', chooseSubject: 'विषय', all: 'सभी',
    myVault: 'मेरा ऑफ़लाइन वॉल्ट', vaultSub: 'इस फोन में सुरक्षित। बिना इंटरनेट पढ़ें।',
    lessons: 'विद्यासेतु के साथ सीखें', saved: 'सहेजा गया', save: 'ऑफ़लाइन सेव करें',
    open: 'पाठ खोलें', listen: 'सुनें', stop: 'रोकें', html: 'गतिविधि शीट',
    qr: 'QR सूचना कार्ड', stars: 'सितारे', streak: 'दैनिक श्रृंखला',
    match: 'जोड़ मिलाएँ', math: 'चित्र गणित प्रयोगशाला', story: 'कथा पाठ',
    matchHint: 'बाएँ कार्ड को दबाएँ, फिर सही दाएँ कार्ड को दबाएँ।',
    great: 'बहुत अच्छा मेल!', tryAgain: 'लगभग सही! फिर कोशिश करें।',
    mathInstruction: 'ब्लॉक गिनें या संख्या रेखा पर जाएँ, फिर उत्तर चुनें!',
    nextRound: 'अगला सेट',
    showHint: 'चित्र संकेत दिखाएँ', hideHint: 'चित्र संकेत छिपाएँ',
    selfCheck: 'स्व-जाँच प्रश्न', next: 'आगे', correct: 'शाबाश! +1 सितारा',
    correctAnswer: 'बहुत अच्छा! आपने एक सितारा कमाया।', tryAnotherNumber: 'गलत है! चित्र संकेत देखें।',
    nextProblem: 'अगली समस्या',
    upload: 'पाठ अपलोड करें', approve: 'स्वीकृत करें', reject: 'अस्वीकृत करें', teacherPick: 'शिक्षक पसंद',
    pending: 'स्वीकृति की प्रतीक्षा', noSaved: 'अभी कोई ऑफ़लाइन पैक नहीं है।',
    progress: 'कक्षा प्रगति', completion: 'गतिविधि पूर्णता',
    askPrompt: 'आप क्या पूछना चाहते हैं?', saveQuestion: 'प्रश्न सहेजें',
    teacherAnswered: 'शिक्षक ने उत्तर दिया', waitingReply: 'उत्तर की प्रतीक्षा', queuedOffline: 'ऑफ़लाइन कतार में',
    allLanguages: 'सभी भाषाएँ', smallest: 'सबसे छोटी (<100 KB)',
    continueTitle: 'सीखना जारी रखें', keepLearning: 'आगे सीखें',
    back: 'पाठ पर लौटें',
    offlineMode: 'ऑफ़लाइन मोड', synced: 'सिंक हुआ', resetDemo: 'डेमो डेटा रीसेट',
    titleLabel: 'पाठ का शीर्षक', languageLabel: 'भाषा', activityType: 'गतिविधि का प्रकार',
    promptLabel: 'गतिविधि निर्देश', contentLabel: 'पाठ / गतिविधि सामग्री', answerLabel: 'सही उत्तर',
    sampleFile: 'नमूना फ़ाइल इस्तेमाल करें', attachmentLabel: 'संलग्नक (वैकल्पिक, <5 MB)', chooseFileError: 'PDF, चित्र, SVG या टेक्स्ट फ़ाइल चुनें',
    fileTooLarge: 'फ़ाइल 5 MB से छोटी होनी चाहिए', noAttachment: 'कोई संलग्नक नहीं', startAnother: 'एक और अपलोड शुरू करें',
    continueButton: 'जारी रखें', submitUpload: 'अपलोड जमा करें', done: 'पूरा हुआ', backButton: 'वापस',
    publishedDistrict: 'जिले के लिए प्रकाशित', queuedUpload: 'अपलोड ऑफ़लाइन कतार में है', submittedUpload: 'स्कूल समीक्षा के लिए जमा किया गया',
    pendingUploads: 'शिक्षक के लंबित अपलोड', noPendingUploads: 'कोई लंबित अपलोड नहीं।', featuredPicks: 'शिक्षक की पसंद',
    verifyTeacher: 'शिक्षक सत्यापित करें', verifiedTeacher: 'सत्यापित', lessonLanguageUsage: 'पाठ भाषा का उपयोग',
    replyRequired: 'भेजने से पहले जवाब लिखें', replySent: 'जवाब भेजा गया',
    districtOverview: 'जिला अवलोकन', schoolAdminConsole: 'विद्यालय प्रशासन कंसोल', districtProgress: 'जिला प्रगति',
    reviewAnalytics: 'समीक्षा और विश्लेषण', activeLearners: 'सक्रिय विद्यार्थी', savedProgress: 'सहेजी गई सीखने की गतिविधि के आधार पर',
    schoolsSynced: 'सिंक किए गए स्कूल', waitingConnection: 'कनेक्शन की प्रतीक्षा', connectedNetwork: 'डेमो नेटवर्क से जुड़ा',
    districtPublish: 'जिला प्रकाशन मोड चालू है', districtPublishDescription: 'नए क्षेत्रीय संसाधन तुरंत प्रकाशित होते हैं।',
    queueApproval: 'स्वीकृति कतार में रखें', queueRejection: 'अस्वीकृति कतार में रखें',
    scanWithWifi: 'स्कूल Wi-Fi से जुड़कर स्कैन करें। मोबाइल डेटा की ज़रूरत नहीं।', printCard: 'कार्ड प्रिंट करें',
    remove: 'हटाएँ', primaryEyebrow: 'विद्यासेतु • प्राथमिक', learningEyebrow: 'प्राथमिक शिक्षा',
    activitiesEyebrow: 'करके सीखें', vaultEyebrow: 'ऑफ़लाइन पहले', qaEyebrow: 'कक्षा समुदाय',
    lessonsCount: 'पाठ', markPick: 'पसंद के रूप में चुनें', footer: 'विद्यासेतु • ऑफ़लाइन सीखना',
    voiceFallback: 'क्षेत्रीय आवाज़ उपलब्ध नहीं; पाठ को हाइलाइट किया जा रहा है।',
    syncedToast: 'स्कूल सर्वर से सिंक हुआ', offlineEnabled: 'ऑफ़लाइन मोड चालू है',
    questionRequired: 'सहेजने से पहले प्रश्न लिखें', questionQueued: 'प्रश्न सिंक के लिए कतार में है', questionSaved: 'प्रश्न सहेजा गया',
    removedOffline: 'ऑफ़लाइन वॉल्ट से हटाया गया', savedOffline: 'ऑफ़लाइन के लिए सहेजा गया', resetDone: 'डेमो डेटा रीसेट हुआ',
    starEarned: 'आपने एक सितारा कमाया!', uploadDetailsRequired: 'पाठ का विवरण पूरा करें',
    attachmentTooLarge: 'संलग्नक 5 MB से छोटा होना चाहिए', enterTitle: 'पहले पाठ का शीर्षक लिखें',
    completeActivity: 'गतिविधि निर्देश, पाठ और सही उत्तर जोड़ें',
    uploadPublishedToast: 'जिले के लिए प्रकाशित', uploadQueuedToast: 'अपलोड ऑफ़लाइन कतार में है', uploadSubmittedToast: 'स्कूल की स्वीकृति के लिए जमा किया गया',
    introEyebrow: 'आपकी सीखने की जगह', chooseLanguageSize: 'पाठ की भाषा और आकार',
    exploreSubjects: 'विषय देखें', classLessons: 'नमूना पाठ', findLesson: 'पाठ खोजें',
    findLessonSub: 'खोलने, सुनने या सहेजने के लिए छोटा पाठ चुनें।',
    continueClass: 'कक्षा 2 · गणित', countMangoes: 'आम गिनें',
    activitySubtitle: 'दो छोटे खेल। डाउनलोड की ज़रूरत नहीं।', start: 'शुरू करें',
    onThisDevice: 'इस डिवाइस पर', offlineSavedSubtitle: 'सहेजे पाठ मोबाइल डेटा के बिना चलते हैं।',
    offlineSavedNotice: 'इस डिवाइस पर सहेजे पाठ', offlineQuestionNotice: 'ऑफ़लाइन मोड · नए सवाल स्कूल Wi-Fi की प्रतीक्षा करते हैं।',
    classroomHelp: 'कक्षा सहायता', askQuestion: 'सवाल पूछें',
    workspaceSubtitle: 'अपनी कक्षा के लिए छोटा पाठ बनाएँ।',
    classSubject: 'कक्षा', listBack: 'विषयों पर लौटें', openSavedLesson: 'सहेजा पाठ खोलें',
    audioNeedsVoice: 'ऑडियो के लिए डिवाइस में भाषा की आवाज़ चाहिए।',
    gamePractice: 'दो छोटे खेल। डाउनलोड की ज़रूरत नहीं।', tapMatchDescription: 'हर फल के लिए सही शब्द खोजें।',
    mathDescription: 'आम गिनें और संख्या चुनें।', wordGame: 'शब्द खेल', pictureColumn: 'चित्र',
    wordColumn: 'शब्द', moreActivities: 'और गतिविधियाँ', countChooseAnswer: 'अपना जवाब चुनें',
    matchStartHint: 'चुनने से पहले कोई भी चित्र सुनें।', wrongMatchHint: 'सही नहीं — फिर कोशिश करें।',
    quizTryHint: 'एक जवाब चुनें। फिर कोशिश कर सकते हैं।',
    chooseMatch: 'चुना गया — अब इसका सही शब्द चुनें।', gameWon: 'आपने एक सितारा कमाया!',
  },
} as const;

function tr(lang: Lang, title: Record<Lang, string>) { return title[lang] || title.en; }
function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] || character));
}

function makeLesson(
  id: number, grade: number, subject: Subject, language: Lang | 'bilingual',
  title: Record<Lang, string>, description: Record<Lang, string>,
  type: ActivityType, sizeKb: number, pages: Record<Lang, string[]>,
  quiz: Lesson['quiz'], teacherPick = false,
): Lesson {
  const habitQuestion = {
    question: {
      en: 'What is a good learning habit?',
      kn: 'ಉತ್ತಮ ಕಲಿಕೆಯ ಅಭ್ಯಾಸ ಯಾವುದು?',
      hi: 'सीखने की अच्छी आदत क्या है?',
    },
    options: {
      en: ['Practice every day', 'Never read', 'Skip the activity'],
      kn: ['ಪ್ರತಿದಿನ ಅಭ್ಯಾಸ', 'ಓದಬೇಡಿ', 'ಚಟುವಟಿಕೆ ಬಿಡಿ'],
      hi: ['रोज़ अभ्यास करें', 'कभी न पढ़ें', 'गतिविधि छोड़ें'],
    },
    correct: 0,
  };
  return { id, grade, subject, language, title, description, type, sizeKb, status: 'approved', teacherPick, content: pages, quiz: quiz.length >= 2 ? quiz : [...quiz, habitQuestion] };
}

export const INITIAL_LESSONS: Lesson[] = [
  makeLesson(1, 2, 'Mathematics', 'en',
    { en: 'Count with mangoes', kn: 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸಿ', hi: 'आम गिनें' },
    { en: 'Count objects one at a time.', kn: 'ವಸ್ತುಗಳನ್ನು ಒಂದೊಂದಾಗಿ ಎಣಿಸಿ.', hi: 'वस्तुओं को एक-एक करके गिनें।' },
    'Math Lab', 68,
    { en: ['Asha has mangoes in a basket. Touch each mango once as you say its number.', '1 mango. 2 mangoes. 3 mangoes.', 'The last number tells you how many mangoes there are. There are 3 mangoes.', 'Count one more mango. How many are there now?'],
      kn: ['ಆಶಾಳ ಬುಟ್ಟಿಯಲ್ಲಿ ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ. ಸಂಖ್ಯೆಯನ್ನು ಹೇಳುತ್ತಾ ಪ್ರತಿ ಹಣ್ಣನ್ನು ಒಮ್ಮೆ ತಟ್ಟಿ ಎಣಿಸಿ.', '1 ಮಾವಿನ ಹಣ್ಣು. 2 ಮಾವಿನ ಹಣ್ಣುಗಳು. 3 ಮಾವಿನ ಹಣ್ಣುಗಳು.', 'ಕೊನೆಯ ಸಂಖ್ಯೆ ಒಟ್ಟು ಎಷ್ಟು ಹಣ್ಣುಗಳಿವೆ ಎಂದು ತಿಳಿಸುತ್ತದೆ. ಒಟ್ಟು 3 ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ.', 'ಇನ್ನೊಂದು ಮಾವಿನ ಹಣ್ಣು ಸೇರಿಸಿ. ಈಗ ಎಷ್ಟು ಇವೆ?'],
      hi: ['आशा की टोकरी में आम हैं। संख्या बोलते हुए हर आम को एक बार छुएँ।', '1 आम। 2 आम। 3 आम।', 'आख़िरी संख्या कुल आम बताती है। कुल 3 आम हैं।', 'एक आम और जोड़ें। अब कितने हुए?'] },
    [
      { question: { en: 'How many mangoes?', kn: 'ಎಷ್ಟು ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ?', hi: 'कितने आम हैं?' }, options: { en: ['2', '3', '4'], kn: ['2', '3', '4'], hi: ['2', '3', '4'] }, correct: 1 },
      { question: { en: 'Add one mango. How many now?', kn: 'ಇನ್ನೊಂದು ಮಾವಿನ ಹಣ್ಣು ಸೇರಿಸಿ. ಈಗ ಎಷ್ಟು?', hi: 'एक आम और जोड़ें। अब कितने?' }, options: { en: ['3', '4', '5'], kn: ['3', '4', '5'], hi: ['3', '4', '5'] }, correct: 1 },
    ]),
  makeLesson(2, 1, 'English', 'bilingual',
    { en: 'Meet the Animal Friends', kn: 'ಪ್ರಾಣಿ ಸ್ನೇಹಿತರನ್ನು ಭೇಟಿ ಮಾಡಿ', hi: 'पशु मित्रों से मिलें' },
    { en: 'Tap words and pictures to match.', kn: 'ಚಿತ್ರಗಳ ಜೊತೆ ಪದಗಳನ್ನು ಹೊಂದಿಸಿ.', hi: 'चित्रों से शब्द मिलाएँ।' },
    'Match', 72,
    { en: ['Cat says meow.', 'Cow says moo.', 'Birds can fly.'],
      kn: ['ಬೆಕ್ಕು ಮಿಯಾವು ಎನ್ನುತ್ತದೆ.', 'ಹಸು ಅಂಬಾ ಎನ್ನುತ್ತದೆ.', 'ಹಕ್ಕಿಗಳು ಹಾರುತ್ತವೆ.'],
      hi: ['बिल्ली म्याऊँ कहती है।', 'गाय मूँ कहती है।', 'पक्षी उड़ते हैं।'] },
    [{ question: { en: 'Which animal can fly?', kn: 'ಯಾವ ಪ್ರಾಣಿ उड़ಲು?', hi: 'कौन उड़ सकता है?' }, options: { en: ['Bird', 'Cow', 'Cat'], kn: ['ಹಕ್ಕಿ', 'ಹಸು', 'ಬೆಕ್ಕು'], hi: ['पक्षी', 'गाय', 'बिल्ली'] }, correct: 0 }], true),
  makeLesson(3, 2, 'Mathematics', 'hi',
    { en: 'Add and Subtract', kn: 'ಕೂಡಿಸಿ ಮತ್ತು ಕಳೆಯಿರಿ', hi: 'जोड़ और घटाव' },
    { en: 'Use blocks to understand + and -.', kn: 'ಕಟ್ಟೆಗಳಿಂದ ಕೂಡುವುದು ಮತ್ತು ಕಳೆಯುವುದು ಕಲಿಯಿರಿ.', hi: 'ब्लॉक से जोड़ना और घटाना सीखें।' },
    'Math Lab', 94,
    { en: ['Take 3 blocks. Add 2 more.', '5 blocks means 3 + 2 = 5.', 'Take away 1 to get 4.'],
      kn: ['3 ಕಟ್ಟೆಗಳು. ಇನ್ನೂ 2 ಸೇರಿಸಿ.', '5 ಕಟ್ಟೆಗಳು ಅಂದರೆ 3 + 2 = 5.', '1 ಕಳೆದು 4 ಆಗುತ್ತದೆ.'],
      hi: ['3 ब्लॉक लें। 2 और जोड़ें।', '5 ब्लॉक मतलब 3 + 2 = 5।', '1 हटाएँ तो 4 बचते हैं।'] },
    [{ question: { en: 'What is 3 + 2?', kn: '3 + 2 ಎಷ್ಟು?', hi: '3 + 2 कितना?' }, options: { en: ['4', '5', '6'], kn: ['4', '5', '6'], hi: ['4', '5', '6'] }, correct: 1 }]),
  makeLesson(4, 2, 'EVS', 'kn',
    { en: 'Our Neighbourhood Plants', kn: 'ನಮ್ಮ ನೆರೆಯ ಸಸ್ಯಗಳು', hi: 'हमारे आसपास के पौधे' },
    { en: 'Observe roots, stems and leaves.', kn: 'ಬೇರು, ಕಾಂಡ ಮತ್ತು ಎಲೆಗಳನ್ನು ಗಮನಿಸಿ.', hi: 'जड़, तना और पत्तियाँ देखें।' },
    'Story', 81,
    { en: ['Roots drink water.', 'Leaves make food in sunlight.', 'Plants give us clean air.'],
      kn: ['ಬೇರುಗಳು ನೀರು ಕುಡಿಯುತ್ತವೆ.', 'ಎಲೆಗಳು ಬಿಸಿಲಿನಲ್ಲಿ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ.', 'ಸಸ್ಯಗಳು ಶುದ್ಧ ಗಾಳಿ ನೀಡುತ್ತವೆ.'],
      hi: ['जड़ें पानी पीती हैं।', 'पत्तियाँ धूप में भोजन बनाती हैं।', 'पेड़ हमें साफ हवा देते हैं।'] },
    [{ question: { en: 'What do plants need?', kn: 'ಸಸ್ಯಗಳಿಗೆ ಏನು ಬೇಕು?', hi: 'पेड़ को क्या चाहिए?' }, options: { en: ['Soil', 'Food packet', 'Toy'], kn: ['ಮಣ್ಣು', 'ಆಹಾರ ಪ್ಯಾಕ್', 'ಆಟಿಕೆ'], hi: ['मिट्टी', 'खाना', 'खिलौना'] }, correct: 0 }]),
  makeLesson(5, 3, 'Mathematics', 'en',
    { en: 'Multiplication Patterns', kn: 'ಗುಣಾಕಾರ ಮಾದರಿಗಳು', hi: 'गुणा के पैटर्न' },
    { en: 'Build equal groups with blocks.', kn: 'ಸಮ ಗುಂಪುಗಳನ್ನು ಕಟ್ಟೆಗಳಿಂದ ಮಾಡಿ.', hi: 'ब्लॉक से बराबर समूह बनाएँ।' },
    'Math Lab', 105,
    { en: ['3 groups of 2 make 6.', 'That is 3 × 2.', 'The answer is 6.'],
      kn: ['2 ರ 3 ಗುಂಪುಗಳು 6.', 'ಇದು 3 × 2.', 'ಉತ್ತರ 6.'],
      hi: ['2 के 3 समूह बनाते हैं 6।', 'यह 3 × 2 है।', 'उत्तर 6 है।'] },
    [{ question: { en: 'What is 3 × 2?', kn: '3 × 2 ಎಷ್ಟು?', hi: '3 × 2 कितना?' }, options: { en: ['5', '6', '7'], kn: ['5', '6', '7'], hi: ['5', '6', '7'] }, correct: 1 }], true),
  makeLesson(6, 3, 'Kannada', 'kn',
    { en: 'Kannada Alphabet Garden', kn: 'ಕನ್ನಡ ವರ್ಣಮಾಲಾ ಉದ್ಯಾನ', hi: 'कन्नड़ वर्णमाला बाग़' },
    { en: 'Learn vowels and consonants.', kn: 'ಸ್ವರ ಮತ್ತು ವ್ಯಂಜನಗಳನ್ನು ಕಲಿಯಿರಿ.', hi: 'स्वर और व्यंजन सीखें।' },
    'Match', 88,
    { en: ['A is the first vowel.', 'Ka is a consonant.', 'Say the letters aloud.'],
      kn: ['ಅ ಮೊದಲ ಸ್ವರ.', 'ಕ ವ್ಯಂಜನ.', 'ಅಕ್ಷರಗಳನ್ನು ಜೋರಾಗಿ ಹೇಳಿ.'],
      hi: ['अ पहला स्वर है।', 'क व्यंजन है।', 'अक्षरों को ज़ोर से बोलें।'] },
    [{ question: { en: 'Which is a Kannada vowel?', kn: 'ಯಾವುದು ಸ್ವರ?', hi: 'कन्नड़ का स्वर कौन सा है?' }, options: { en: ['ಅ', 'ಕ', 'ಟ'], kn: ['ಅ', 'ಕ', 'ಟ'], hi: ['अ', 'क', 'ट'] }, correct: 0 }]),
  makeLesson(7, 4, 'EVS', 'hi',
    { en: 'Water around Us', kn: 'ಸುತ್ತಲಿನ ನೀರು', hi: 'हमारे आसपास पानी' },
    { en: 'Explore rivers, rain and wells.', kn: 'ನದಿಗಳು, ಮಳೆ ಮತ್ತು ಬಾವಿಗಳನ್ನು ತಿಳಿಯಿರಿ.', hi: 'नदी, बारिश और कुआँ जानें।' },
    'Story', 98,
    { en: ['Water evaporates in heat.', 'Clouds bring rain.', 'Save every drop.'],
      kn: ['ಬಿಸಿಲಿನಲ್ಲಿ ನೀರು ಆವಿಯಾಗುತ್ತದೆ.', 'ಮೋಡಗಳು ಮಳೆ ತರುತ್ತವೆ.', 'ಪ್ರತಿ ಹನಿ ಉಳಿಸಿ.'],
      hi: ['गर्मी में पानी वाष्प बनता है।', 'बादल बारिश लाते हैं।', 'हर बूंद बचाएँ।'] },
    [{ question: { en: 'Where does rain come from?', kn: 'ಮಳೆ ಎಲ್ಲಿಂದ ಬರುತ್ತದೆ?', hi: 'बारिश कहाँ से आती है?' }, options: { en: ['Clouds', 'Sand', 'Road'], kn: ['ಮೋಡ', 'ಮಣ್ಣು', 'ರಸ್ತೆ'], hi: ['बादल', 'रेत', 'सड़क'] }, correct: 0 }]),
  makeLesson(8, 4, 'Hindi', 'hi',
    { en: 'Hindi Vowel Story', kn: 'ಹಿಂದಿ ಸ್ವರ ಕಥೆ', hi: 'हिंदी स्वर कहानी' },
    { en: 'Recognise स्वर with pictures.', kn: 'ಚಿತ್ರಗಳ ಸಹಾಯದಿಂದ ಸ್ವರಗಳನ್ನು ಗುರುತಿಸಿ.', hi: 'चित्रों से स्वर पहचानें।' },
    'Match', 92,
    { en: ['अ से अनार।', 'इ से इमली।', 'उ से उल्लू।'],
      kn: ['ಅತ್ತಿಗೆ ಪತ್ರ.', 'ಇಂದಳ.', 'ಉಡುಪಿ.'],
      hi: ['अ से अनार।', 'इ से इमली।', 'उ से उल्लू।'] },
    [{ question: { en: 'अ goes with?', kn: 'ಅ ಯಾವುದರ ಜೊತೆಗೆ?', hi: 'अ किसके साथ?' }, options: { en: ['अनार', 'इमली', 'उल्लू'], kn: ['ಅನಾರ', 'ಇಮಲಿ', 'ಉಲ್ಲೂ'], hi: ['अनार', 'इमली', 'उल्लू'] }, correct: 0 }]),
  makeLesson(9, 5, 'English', 'en',
    { en: 'The Wise Tree', kn: 'ಬುದ್ಧಿವಂತ ಮರ', hi: 'समझदार पेड़' },
    { en: 'Read a short story and answer.', kn: 'ಕಿರು ಕಥೆ ಓದಿ ಉತ್ತರಿಸಿ.', hi: 'छोटी कहानी पढ़ें और उत्तर दें।' },
    'Story', 118,
    { en: ['A small tree asked for help.', 'Children watered it every day.', 'Soon it gave shade and fruits.'],
      kn: ['ಒಂದು ಸಣ್ಣ ಮರ ಸಹಾಯ ಕೇಳಿತು.', 'ಮಕ್ಕಳು ಪ್ರತಿದಿನ ನೀರು ಹಾಯಿಸಿದರು.', 'ಮರವು ನೆರಳು ಮತ್ತು ಹಣ್ಣು ನೀಡಿತು.'],
      hi: ['एक छोटे पेड़ ने मदद माँगी।', 'बच्चों ने रोज पानी दिया।', 'उसने छाया और फल दिए।'] },
    [{ question: { en: 'How did children help?', kn: 'ಮಕ್ಕಳು ಹೇಗೆ ಸಹಾಯ ಮಾಡಿದರು?', hi: 'बच्चों ने कैसे मदद की?' }, options: { en: ['They watered it', 'They cut it', 'They ignored it'], kn: ['ನೀರು ಹಾಯಿಸಿದರು', 'ಕತ್ತರಿಸಿದರು', 'ನಿರ್ಲಕ್ಷಿಸಿದರು'], hi: ['पानी दिया', 'काट दिया', 'अनदेखा किया'] }, correct: 0 }], true),
  makeLesson(10, 5, 'Mathematics', 'bilingual',
    { en: 'Fractions with Food', kn: 'ಆಹಾರದಿಂದ ಭಿನ್ನರಾಶಿ', hi: 'खाने से भिन्न' },
    { en: 'Divide a pizza into equal shares.', kn: 'ಪಿಜ್ಜಾವನ್ನು ಸಮ ಭಾಗಗಳಲ್ಲಿ ವಿಭಜಿಸಿ.', hi: 'पिज़्ज़ा को बराबर हिस्सों में बाँटें।' },
    'Math Lab', 124,
    { en: ['Cut one pizza into 2 equal halves.', 'Cut it into 4 equal quarters.', 'Two quarters make one half.'],
      kn: ['ಒಂದು ಪಿಜ್ಜಾವನ್ನು 2 ಸಮ ಭಾಗ ಮಾಡಿ.', '4 ಸಮ ಭಾಗ ಮಾಡಿ.', '2 ಕಾಲುಭಾಗ ಒಂದು ಅರ್ಧ.'],
      hi: ['पिज़्ज़ा को 2 बराबर आधे करें।', '4 बराबर चौथाई करें।', 'दो चौथाई एक आधा है।'] },
    [{ question: { en: 'How many halves make a whole?', kn: 'ಒಟ್ಟು ಮಾಡಲು ಎಷ್ಟು ಅರ್ಧಗಳು?', hi: 'पूरे में कितने आधे होते हैं?' }, options: { en: ['1', '2', '4'], kn: ['1', '2', '4'], hi: ['1', '2', '4'] }, correct: 1 }]),
];

let generatedId = 100;
for (const gradeNumber of grades) {
  for (const subjectName of subjects) {
    for (const language of ['en', 'kn', 'hi'] as Lang[]) {
      if (INITIAL_LESSONS.some(lesson => lesson.grade === gradeNumber && lesson.subject === subjectName && lesson.language === language)) continue;
      const localizedSubject = subjectLabel(language, subjectName);
      const title = {
        en: `Class ${gradeNumber} ${subjectName} Basics`,
        kn: `${gradeNumber}ನೇ ತರಗತಿ ${localizedSubject} ಪಾಠ`,
        hi: `कक्षा ${gradeNumber} ${localizedSubject} पाठ`,
      };
      const description = {
        en: `A short ${subjectName} activity for Class ${gradeNumber}.`,
        kn: `${gradeNumber}ನೇ ತರಗತಿಯ ಮಕ್ಕಳಿಗಾಗಿ ಚಿಕ್ಕ ${localizedSubject} ಚಟುವಟಿಕೆ.`,
        hi: `कक्षा ${gradeNumber} के बच्चों के लिए छोटी ${localizedSubject} गतिविधि।`,
      };
      const textByLanguage: Record<Lang, string[]> = subjectName === 'Mathematics'
        ? { en: ['Count the picture blocks from 1 to 5.', 'Add two groups and compare.', 'Say the answer aloud.'], kn: ['ಚಿತ್ರದ ಕಟ್ಟೆಗಳನ್ನು ೧ರಿಂದ ೫ರವರೆಗೆ ಎಣಿಸಿ.', 'ಎರಡು ಗುಂಪುಗಳನ್ನು ಸೇರಿಸಿ ಹೋಲಿಸಿ.', 'ಉತ್ತರವನ್ನು ಜೋರಾಗಿ ಹೇಳಿ.'], hi: ['चित्र के ब्लॉक 1 से 5 तक गिनें।', 'दो समूह जोड़कर तुलना करें।', 'उत्तर ज़ोर से बोलें।'] }
        : subjectName === 'EVS'
          ? { en: ['Look at the plants and animals near you.', 'Notice what they need to live.', 'Tell a friend one thing you observed.'], kn: ['ನಿಮ್ಮ ಬಳಿಯ ಸಸ್ಯ ಮತ್ತು ಪ್ರಾಣಿಗಳನ್ನು ನೋಡಿ.', 'ಅವುಗಳಿಗೆ ಬದುಕಲು ಏನು ಬೇಕು ಗಮನಿಸಿ.', 'ನೀವು ಗಮನಿಸಿದ ಒಂದು ವಿಷಯವನ್ನು ಗೆಳೆಯರಿಗೆ ಹೇಳಿ.'], hi: ['अपने पास के पौधों और जानवरों को देखें।', 'जीने के लिए उन्हें क्या चाहिए, पहचानें।', 'एक बात अपने मित्र को बताएँ।'] }
          : { en: ['Look at the letters and say each sound.', 'Match each word with its picture.', 'Read the words once more.'], kn: ['ಅಕ್ಷರಗಳನ್ನು ನೋಡಿ ಅವುಗಳ ಧ್ವನಿಯನ್ನು ಹೇಳಿ.', 'ಪ್ರತಿ ಪದವನ್ನು ಅದರ ಚಿತ್ರಕ್ಕೆ ಹೊಂದಿಸಿ.', 'ಪದಗಳನ್ನು ಮತ್ತೊಮ್ಮೆ ಓದಿ.'], hi: ['अक्षरों को देखकर उनकी ध्वनि बोलें।', 'हर शब्द को उसके चित्र से मिलाएँ।', 'शब्दों को फिर से पढ़ें।'] };
      const prompts: Record<Lang, string> = {
        en: 'Which activity helps you learn?',
        kn: 'ಕಲಿಯಲು ಯಾವ ಚಟುವಟಿಕೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ?',
        hi: 'सीखने में कौन सी गतिविधि मदद करती है?',
      };
      const options: Record<Lang, string[]> = {
        en: ['Count and practise', 'Close the book', 'Skip the activity'],
        kn: ['ಎಣಿಸಿ ಅಭ್ಯಾಸ ಮಾಡಿ', 'ಪುಸ್ತಕ ಮುಚ್ಚಿ', 'ಚಟುವಟಿಕೆ ಬಿಡಿ'],
        hi: ['गिनें और अभ्यास करें', 'किताब बंद करें', 'गतिविधि छोड़ें'],
      };
      INITIAL_LESSONS.push(makeLesson(
        generatedId++, gradeNumber, subjectName, language, title, description,
        subjectName === 'Mathematics' ? 'Math Lab' : subjectName === 'EVS' ? 'Story' : 'Match', 68 + gradeNumber * 6,
        { en: textByLanguage.en, kn: textByLanguage.kn, hi: textByLanguage.hi },
        [{ question: prompts, options, correct: 0 }],
      ));
    }
  }
}

function saveAttachment(id: number, file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('vidyasetu-attachments', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(request.error || new Error('Could not open offline attachment storage'));
    request.onsuccess = () => {
      const transaction = request.result.transaction('files', 'readwrite');
      transaction.objectStore('files').put(file, id);
      transaction.oncomplete = () => { request.result.close(); resolve(); };
      transaction.onerror = () => { request.result.close(); reject(transaction.error || new Error('Could not save attachment offline')); };
    };
  });
}

function clearAttachments(): Promise<void> {
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase('vidyasetu-attachments');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error || new Error('Could not clear offline attachments'));
    request.onblocked = () => reject(new Error('Close other VidyaSetu tabs before resetting attachment data'));
  });
}

function Modal({ title, onClose, children, wide = false, closeLabel = 'Close' }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; closeLabel?: string }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className={`modal-panel ${wide ? 'wide' : ''}`}>
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={closeLabel}><X size={22}/></button></div>
        {children}
      </div>
    </div>
  );
}

function MatchGame({ lang, setLanguage, grade, t, round, setRound, leftPicked, setLeftPicked, status, setStatus, speak, awardStars, onMoreActivities }: {
  grade: number;
  lang: Lang; setLanguage: (lang: Lang) => void; t: (typeof copy)[Lang]; round: number; setRound: (n: number) => void;
  leftPicked: number | null; setLeftPicked: (n: number | null) => void;
  status: string; setStatus: (s: string) => void; speak: (text: string) => void; awardStars: (n: number, grade?: number) => void; onMoreActivities: () => void;
}) {
  const sets = [
    { left: [{ emoji: '🥭', text: { en: 'Mango', kn: 'ಮಾವಿನ ಹಣ್ಣು', hi: 'आम' } }, { emoji: '🍎', text: { en: 'Apple', kn: 'ಸೇಬು', hi: 'सेब' } }, { emoji: '🍌', text: { en: 'Banana', kn: 'ಬಾಳೆಹಣ್ಣು', hi: 'केला' } }],
      right: [1, 2, 0] },
    { left: [{ emoji: '🐘', text: { en: 'Elephant', kn: 'ಆನೆ', hi: 'हाथी' } }, { emoji: '🦜', text: { en: 'Parrot', kn: 'ಗಿಳಿ', hi: 'तोता' } }, { emoji: '🐟', text: { en: 'Fish', kn: 'ಮೀನು', hi: 'मछली' } }],
      right: [1, 0, 2] },
    { left: [{ emoji: '🍊', text: { en: 'Orange', kn: 'ಕಿತ್ತಳೆ', hi: 'संतरा' } }, { emoji: '🍇', text: { en: 'Grapes', kn: 'ದ್ರಾಕ್ಷಿ', hi: 'अंगूर' } }, { emoji: '🍍', text: { en: 'Pineapple', kn: 'ಅನಾನಸ್', hi: 'अनानास' } }],
      right: [2, 0, 1] },
    { left: [{ emoji: '●', text: { en: 'Circle', kn: 'ವೃತ್ತ', hi: 'गोला' } }, { emoji: '■', text: { en: 'Square', kn: 'ಚೌಕ', hi: 'वर्ग' } }, { emoji: '▲', text: { en: 'Triangle', kn: 'ತ್ರಿಕೋನ', hi: 'त्रिकोण' } }],
      right: [2, 0, 1] },
  ];
  const set = sets[round % sets.length];
  const pairs = set.left.map((item, i) => ({ left: item, right: i }));
  const [matched, setMatched] = useState<number[]>([]);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);

  function pickRight(index: number) {
    if (leftPicked === null) { setStatus(lang === 'kn' ? 'ಮೊದಲು ಎಡ ಕಾರ್ಡ್ ತಟ್ಟಿ.' : lang === 'hi' ? 'पहले बाएँ कार्ड को चुनें।' : 'Choose a card on the left first.'); return; }
    if (set.right[index] === leftPicked) {
      const next = [...matched, leftPicked]; setMatched(next);
      setStatus(`${next.length}/3 matched`);
      setLeftPicked(null);
      if (next.length === set.left.length) {
        awardStars(1, grade);
        setStatus(`${t.great} ${t.gameWon}`);
      }
    } else {
      setStatus(t.tryAgain);
      setWrongIndex(index);
      window.setTimeout(() => setWrongIndex(null), 650);
    }
  }
  function reset() { setMatched([]); setLeftPicked(null); setStatus(''); setRound(round + 1); }

  return <div className="match-game">
    <div className="game-language"><strong>{lang === 'kn' ? 'ಭಾಷೆ' : lang === 'hi' ? 'भाषा' : 'Language'}</strong>
      <button className={lang === 'kn' ? 'active' : ''} onClick={() => setLanguage('kn')}>ಕನ್ನಡ</button>
      <button className={lang === 'hi' ? 'active' : ''} onClick={() => setLanguage('hi')}>हिन्दी</button>
      <button className={lang === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button>
    </div>
    <p className="activity-instruction">{t.matchHint}</p>
    <div className="match-board">
      <div className="match-column">
        {pairs.map((pair, i) => <button key={i} disabled={matched.includes(i)} className={`match-card ${leftPicked === i ? 'picked' : ''} ${matched.includes(i) ? 'matched' : ''}`} onClick={() => { setLeftPicked(i); setStatus(`${tr(lang, pair.left.text)} ${t.chooseMatch}`); speak(tr(lang, pair.left.text)); }}>
          <span className="emoji">{pair.left.emoji}</span><strong>{tr(lang, pair.left.text)}</strong><span className="listen-dot" onClick={e => { e.stopPropagation(); speak(tr(lang, pair.left.text)); }}><Volume2 size={15}/></span>
        </button>)}
      </div>
      <div className="match-column right">
        {set.right.map((original, index) => <button key={index} disabled={matched.includes(original)} className={`match-card word-card ${matched.includes(original) ? 'matched' : ''} ${wrongIndex === index ? 'wrong-match' : ''}`} onClick={() => pickRight(index)}>
          <strong>{tr(lang, set.left[original].text)}</strong>
        </button>)}
      </div>
    </div>
    {status && <div className={status.includes('Almost') || status.includes('సರಿ') || status.includes('लगभग') ? 'activity-status wrong' : 'activity-status'}>{status}</div>}
    {matched.length === set.left.length && <div className="game-actions"><button className="primary-btn" onClick={reset}>{t.nextRound}</button><button className="secondary-btn" onClick={onMoreActivities}>{t.moreActivities}</button></div>}
  </div>;
}

function MathLab({ lang, grade, t, problem, setProblem, answer, setAnswer, hint, setHint, awardStars, onMoreActivities }: {
  grade: number;
  lang: Lang; t: (typeof copy)[Lang]; problem: number; setProblem: (n: number) => void;
  answer: number | null; setAnswer: (n: number | null) => void; hint: boolean; setHint: (b: boolean) => void;
  awardStars: (n: number, grade?: number) => void; onMoreActivities: () => void;
}) {
  const problems = [
    { a: 5, b: 0, op: 'count', result: 5 }, { a: 3, b: 1, op: '+', result: 4 },
    { a: 7, b: 2, op: '-', result: 5 },
    { a: 2, b: 4, op: '×', result: 8 }, { a: 4, b: 3, op: '+', result: 7 },
    { a: 9, b: 4, op: '-', result: 5 },
  ];
  const p = problems[problem % problems.length];
  const [status, setStatus] = useState('');
  const options = [Math.max(1, p.result - 2), Math.max(1, p.result - 1), p.result, p.result + 1];

  function choose(n: number) {
    if (answer === p.result) return;
    setAnswer(n);
    if (n === p.result) { setStatus(t.correctAnswer); awardStars(1, grade); }
    else setStatus(t.tryAnotherNumber);
  }
  function next() { setProblem(problem + 1); setAnswer(null); setHint(false); setStatus(''); }

  return <div className="math-lab">
    <p className="activity-instruction">{t.mathInstruction}</p>
    <div className="math-board">
      {p.op === 'count' ? <div className="mango-tray">{Array.from({ length: p.a }).map((_, i) => <span key={i} aria-hidden="true">🥭</span>)}</div> :
        <div className="block-area">
          {Array.from({ length: p.a }).map((_, i) => <span className="block blue" key={`a${i}`}/>)}
          {p.op !== '-' && Array.from({ length: p.b }).map((_, i) => <span className="block green" key={`b${i}`}/>)}
        </div>}
      <div className="math-equation">{p.op === 'count' ? (lang === 'kn' ? 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸಿ' : lang === 'hi' ? 'आम गिनें' : 'How many mangoes?') : <>{p.a} <b>{p.op}</b> {p.b} = ?</>}</div>
      {hint && <div className="number-line"><span>0</span>{Array.from({ length: 9 }).map((_, i) => <span key={i} className={i + 1 <= p.result ? 'lit' : ''}>{i + 1}</span>)}</div>}
      <button className="secondary-btn hint-button" onClick={() => setHint(!hint)}>{hint ? t.hideHint : t.showHint}</button>
      <h3 className="answer-heading">{t.countChooseAnswer}</h3>
      <div className="answer-row">{options.map(n => <button key={n} className={answer === n ? n === p.result ? 'correct-answer' : 'wrong-answer' : ''} onClick={() => choose(n)}>{n}</button>)}</div>
      {status && <div className={status.includes('Not') || status.includes('ఇಲ್ಲ') || status.includes('नही') ? 'activity-status wrong' : 'activity-status'}>{status}</div>}
      {answer === p.result && <div className="game-actions"><button className="primary-btn" onClick={next}>{t.nextProblem}</button><button className="secondary-btn" onClick={onMoreActivities}>{t.moreActivities}</button></div>}
    </div>
  </div>;
}

function ReaderQuiz({ lesson, lang, isOffline, speak, complete, backToLearn }: {
  lesson: Lesson; lang: Lang; isOffline: boolean; speak: (text: string) => void; complete: () => void; backToLearn: () => void;
}) {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [misses, setMisses] = useState(0);
  const [socraticHint, setSocraticHint] = useState<{ text: string; tier: ExecutionTier } | null>(null);
  const question = lesson.quiz[questionIndex];
  if (finished) return <div className="reader-quiz quiz-complete">
    <h3>{lang === 'kn' ? 'ಒಂದು ನಕ್ಷತ್ರ ಗಳಿಸಿದ್ದೀರಿ!' : lang === 'hi' ? 'आपने एक सितारा कमाया!' : 'One star earned!'}</h3>
    <Star fill="currentColor" size={32}/>
    <button className="primary-btn" onClick={backToLearn}>{lang === 'kn' ? 'ಕಲಿಕೆಗೆ ಹಿಂತಿರುಗಿ' : lang === 'hi' ? 'सीखने पर लौटें' : 'Back to Learn'}</button>
  </div>;

  const isCorrect = selected === question.correct;

  async function pickOption(optionIndex: number) {
    setSelected(optionIndex);
    const ok = optionIndex === question.correct;
    recordSkillSignal({ subject: lesson.subject, topic: lesson.title.en, correct: ok });
    if (ok) {
      setMisses(0);
      setSocraticHint(null);
    } else {
      const nextMisses = misses + 1;
      setMisses(nextMisses);
      if (nextMisses >= 2) {
        const res = await smartAiRouter.getSocraticHint({
          question: question.question[lang],
          context: lesson.content[lang].join(' '),
          grade: lesson.grade,
          lang,
          isOffline,
        });
        setSocraticHint({ text: res.data, tier: res.tier });
      }
    }
  }

  return <div className="reader-quiz">
    <h3>{lang === 'kn' ? 'ಸ್ವಯಂ ಪರಿಶೀಲನೆ' : lang === 'hi' ? 'स्व-जाँच प्रश्न' : 'Self-Check Quiz'} <small>{questionIndex + 1} of {lesson.quiz.length}</small></h3>
    <div className="quiz-question">
      <p>{question.question[lang]} <button className="listen-inline" onClick={() => speak(question.question[lang])} aria-label={copy[lang].listen}><Volume2 size={17}/></button></p>
      <div className="quiz-options">{question.options[lang].map((option, optionIndex) =>
        <button key={optionIndex} className={selected === optionIndex ? isCorrect ? 'correct' : 'wrong' : ''}
          onClick={() => void pickOption(optionIndex)}>{option}</button>)}</div>
      {selected !== null && <p className={isCorrect ? 'quiz-feedback correct-text' : 'quiz-feedback wrong-text'}>
        {isCorrect ? (lang === 'kn' ? 'ಸರಿಯಾದ ಉತ್ತರ! ಚೆನ್ನಾಗಿ ಮಾಡಿದ್ದೀರಿ.' : lang === 'hi' ? 'सही जवाब! बहुत अच्छा।' : 'Correct! Well done.') : (lang === 'kn' ? 'ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ — ನೀವು ಹತ್ತಿರದಲ್ಲಿದ್ದೀರಿ!' : lang === 'hi' ? 'फिर से कोशिश करें — आप करीब हैं!' : 'Almost! Take a deep breath and try again.')}
      </p>}
      {socraticHint && !isCorrect && (
        <div className="ai-callout-card" style={{ marginTop: 8 }}>
          <div className="ai-status-row">
            <strong>✨ {lang === 'kn' ? 'ಸಹಾಯಕ ಸುಳಿವು' : lang === 'hi' ? 'सहायक संकेत' : 'Adaptive Socratic Hint'}</strong>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="source-badge">{socraticHint.tier === 'local_fallback' ? 'Smart Local Mode' : 'Gemini AI'}</span>
              <button className="secondary-btn" onClick={() => speak(socraticHint.text)}><Volume2 size={14}/> {copy[lang].listen}</button>
            </div>
          </div>
          <p>{socraticHint.text}</p>
        </div>
      )}
      {isCorrect && <button className="primary-btn" onClick={() => {
        if (questionIndex === lesson.quiz.length - 1) { complete(); setFinished(true); }
        else { setQuestionIndex(index => index + 1); setSelected(null); setMisses(0); setSocraticHint(null); }
      }}>{questionIndex === lesson.quiz.length - 1 ? (lang === 'kn' ? 'ಮುಗಿಸಿ' : lang === 'hi' ? 'पूरा करें' : 'Finish') : (lang === 'kn' ? 'ಮುಂದಿನ ಪ್ರಶ್ನೆ' : lang === 'hi' ? 'अगला प्रश्न' : 'Next question')}</button>}
    </div>
  </div>;
}

function QrModal({ lesson, lang, onClose }: { lesson: Lesson; lang: Lang; onClose: () => void }) {
  const t = copy[lang];
  const url = lesson.slug ? `${window.location.origin}/l/${lesson.slug}` : `${window.location.origin}/?lesson=${lesson.id}`;
  function printCard() { window.print(); }
  return <Modal title={lang === 'kn' ? 'QR ನೋಟಿಸ್ ಕಾರ್ಡ್' : lang === 'hi' ? 'QR सूचना कार्ड' : 'QR Classroom Card'} onClose={onClose} closeLabel={lang === 'kn' ? 'ಮುಚ್ಚಿ' : lang === 'hi' ? 'बंद करें' : 'Close'}>
    <div className="printable-qr-card">
      <div className="qr-school">VIDYASETU • GOVERNMENT SCHOOL</div>
      <QRCodeSVG value={url} size={180} level="M" includeMargin/>
      <h3>{tr(lang, lesson.title)}</h3>
      <p>{t.scanWithWifi}</p>
      <small>Lesson {lesson.id} • Class {lesson.grade} • {lesson.subject}</small>
    </div>
    <div className="modal-actions"><button className="primary-btn" onClick={printCard}><Printer size={18}/> {t.printCard}</button></div>
  </Modal>;
}

function AdminPanel({ role, lang, t, lessons, pending, isOffline, aiConfigured, scores, lessonViews, languageViews, activityCompletions, officerOverview, approve, reject, togglePick, verifiedTeachers, toggleVerifiedTeacher, onOpenAiSetup }: {
  role: Role; lang: Lang; t: (typeof copy)[Lang]; lessons: Lesson[]; pending: PendingUpload[];
  isOffline: boolean; aiConfigured: boolean;
  scores: Record<number, number>; lessonViews: Record<number, number>; languageViews: Record<Lang, number>; activityCompletions: Record<number, number>;
  officerOverview: OfficerOverview | null;
  approve: (id: number) => void; reject: (id: number) => void;
  togglePick: (id: number) => void; verifiedTeachers: string[]; toggleVerifiedTeacher: (name: string) => void;
  onOpenAiSetup: () => void;
}) {
  const aiT = aiLabels[lang];
  const [aiReviewMap, setAiReviewMap] = useState<Record<number, (AiUploadReview & { fromCache?: boolean }) | string>>({});
  const [aiReviewLoading, setAiReviewLoading] = useState<number | null>(null);
  const [clusterBrief, setClusterBrief] = useState<{ actions: string[]; fromCache: boolean } | null>(null);
  const [clusterBriefNotice, setClusterBriefNotice] = useState('');
  const [clusterBriefLoading, setClusterBriefLoading] = useState(false);

  async function runAiReview(u: PendingUpload) {
    setAiReviewLoading(u.id);
    try {
      const res = await aiClient.reviewUpload({ title: u.title, content: u.content, grade: u.grade, lang, isOffline });
      setAiReviewMap(prev => ({ ...prev, [u.id]: { ...res.data, fromCache: res.fromCache } }));
    } catch (err) {
      setAiReviewMap(prev => ({
        ...prev,
        [u.id]: err instanceof Error ? err.message : 'AI unavailable',
      }));
    } finally {
      setAiReviewLoading(null);
    }
  }

  async function runClusterBrief(metricsSummary: string) {
    setClusterBriefLoading(true);
    setClusterBriefNotice('');
    try {
      const res = await aiClient.generateClusterBrief({ metricsSummary, lang, isOffline });
      setClusterBrief({ actions: res.data.actions, fromCache: res.fromCache });
    } catch (err) {
      setClusterBriefNotice(err instanceof Error ? err.message : 'AI unavailable');
    } finally {
      setClusterBriefLoading(false);
    }
  }
  const approvedLessons = lessons.filter(lesson => lesson.status === 'approved');
  const completedLessons = Object.keys(scores).filter(id => scores[Number(id)] > 0).length;
  const activityCount = Object.values(activityCompletions).reduce((sum, value) => sum + value, 0);
  const localCompletionPercent = approvedLessons.length ? Math.min(100, Math.round((completedLessons + activityCount) / (approvedLessons.length + grades.length * 2) * 100)) : 0;
  const localActiveLearners = completedLessons > 0 || activityCount > 0 || Object.values(lessonViews).some(count => count > 0) ? 1 : 0;
  const useDbMetrics = role === 'education_officer' && officerOverview !== null;
  const completionPercent = useDbMetrics ? officerOverview.kpis.completionRate : localCompletionPercent;
  const activeLearners = useDbMetrics ? officerOverview.kpis.activeLearners : localActiveLearners;
  const schoolsSyncedCount = isOffline ? 0 : useDbMetrics ? officerOverview.kpis.schoolsSynced : role === 'education_officer' ? 12 : 1;
  const gradeStats = useDbMetrics
    ? officerOverview.classCompletion.map(item => ({ grade: item.grade, percent: item.percent }))
    : grades.map(gradeNumber => {
        const gradeLessons = approvedLessons.filter(lesson => lesson.grade === gradeNumber);
        const done = gradeLessons.filter(lesson => (scores[lesson.id] || 0) > 0).length + (activityCompletions[gradeNumber] || 0);
        return { grade: gradeNumber, percent: gradeLessons.length ? Math.min(100, Math.round(done / (gradeLessons.length + 2) * 100)) : 0 };
      });
  const languageTotal = Object.values(languageViews).reduce((sum, value) => sum + value, 0);
  const languageStats: [Lang, string][] = [['en', 'English'], ['kn', 'ಕನ್ನಡ'], ['hi', 'हिन्दी']];
  const uploadStatusLabel = (status: PendingUpload['status']) => status === 'queued_offline' ? t.queuedOffline
    : status === 'approval_queued' ? t.queueApproval
      : status === 'rejection_queued' ? t.queueRejection : t.pending;
  return <section className="admin-page">
    <div className="section-heading"><div><span>{role === 'education_officer' ? t.districtOverview : t.schoolAdminConsole}</span><h2>{role === 'education_officer' ? t.districtProgress : t.reviewAnalytics}</h2></div></div>
    <div className="kpi-grid">
      <article><span>{t.activeLearners}</span><strong>{activeLearners}</strong><small>{t.savedProgress}</small></article>
      <article><span>{t.completion}</span><strong>{completionPercent}%</strong><small>{completedLessons + activityCount} completed lessons & activities</small></article>
      <article><span>{t.schoolsSynced}</span><strong>{schoolsSyncedCount}</strong><small>{isOffline ? t.waitingConnection : t.connectedNetwork}</small></article>
    </div>
    {role === 'school_admin' && <>
      <h3>{t.pendingUploads}</h3>
      {pending.length === 0 ? <div className="empty-state"><ShieldCheck size={34}/><p>{t.noPendingUploads}</p></div> : <div className="pending-list">
        {pending.map(u => {
          const dup = findDuplicateTitle(u.title, approvedLessons.map(l => l.title.en));
          return <div className="pending-row" key={u.id} style={{ flexWrap: 'wrap' }}>
          <div>
            <strong>{u.title}</strong>
            <small>{gradeLabel(lang, u.grade)} • {subjectLabel(lang, u.subject)} • {u.language === 'en' ? 'English' : u.language === 'kn' ? 'ಕನ್ನಡ' : u.language === 'hi' ? 'हिन्दी' : 'Bilingual'} • {u.sizeKb} KB • {uploadStatusLabel(u.status)}</small>
            <div className="library-badges" style={{ marginTop: 6 }}>
              <span className="source-badge">{dup ? `⚠ Similar to "${dup}"` : '✓ Unique title'}</span>
              <span className="access-badge">{u.sizeKb < 100 ? '✓ 2G/3G Ready' : `${u.sizeKb} KB`}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="secondary-btn ai-btn" onClick={() => runAiReview(u)} disabled={aiReviewLoading === u.id}><Sparkles size={14}/> {aiReviewLoading === u.id ? '...' : aiT.aiReview}</button>
            <button className="approve-btn" onClick={() => approve(u.id)}>{isOffline ? t.queueApproval : t.approve}</button>
            <button className="reject-btn" onClick={() => reject(u.id)}>{isOffline ? t.queueRejection : t.reject}</button>
          </div>
          {aiReviewMap[u.id] && (
            <div className="ai-callout-card" style={{ width: '100%', marginTop: 8 }}>
              {typeof aiReviewMap[u.id] === 'string' ? (
                <div className="ai-status-row"><span className="ai-badge-muted">✨ {aiReviewMap[u.id] as string}</span><button className="secondary-btn" onClick={onOpenAiSetup}>{aiT.aiSetup}</button></div>
              ) : (
                <div>
                  <div className="ai-status-row">
                    <strong>✨ {aiT.aiReview}</strong>
                    {(aiReviewMap[u.id] as AiUploadReview & { fromCache?: boolean }).fromCache && <span className="source-badge">{aiT.cachedOffline}</span>}
                  </div>
                  <p><strong>{aiT.gradeFit}:</strong> {(aiReviewMap[u.id] as AiUploadReview).gradeFit} · <strong>{aiT.safetyStatus}:</strong> {(aiReviewMap[u.id] as AiUploadReview).safetyStatus} · <strong>Duplicate Check:</strong> {dup ? `Possible match (${dup})` : 'Clear'}</p>
                  <p><strong>{aiT.suggestion}:</strong> {(aiReviewMap[u.id] as AiUploadReview).suggestion}</p>
                </div>
              )}
            </div>
          )}
        </div>;})}
      </div>}
      <h3>{t.featuredPicks}</h3>
      <div className="pending-list">{lessons.filter(l => l.status === 'approved').filter((lesson, index) => index < 6 || lesson.teacherCreated).map(lesson =>
        <div className="pending-row" key={lesson.id}>
          <div><strong>{tr('en', lesson.title)}</strong><small>Class {lesson.grade} • {lesson.subject}</small></div>
          <button className={lesson.teacherPick ? 'approve-btn' : 'secondary-btn'} onClick={() => togglePick(lesson.id)}>{lesson.teacherPick ? `★ ${t.teacherPick}` : `☆ ${t.markPick}`}</button>
        </div>)}</div>
      <h3>Teacher verification</h3>
      <div className="pending-list">{['Meera Sharma', 'Ravi Kumar'].map(name =>
        <div className="pending-row" key={name}>
          <div><strong>{name}</strong><small>Government Primary School • Teacher</small></div>
          <button className={verifiedTeachers.includes(name) ? 'approve-btn' : 'secondary-btn'} onClick={() => toggleVerifiedTeacher(name)}>
            <UserCheck size={16}/> {verifiedTeachers.includes(name) ? t.verifiedTeacher : t.verifyTeacher}
          </button>
        </div>)}</div>
    </>}
    {role === 'education_officer' && <div className="district-banner"><ShieldCheck size={26}/><div><strong>{t.districtPublish}</strong><p>{t.districtPublishDescription}</p></div></div>}
    {role === 'education_officer' && <div className="school-cards">{(officerOverview?.schools.slice(0, 6) || [
      { id: 1, name: 'Gov. School 01', activeLearners: localActiveLearners },
      { id: 2, name: 'Gov. School 02', activeLearners: 0 },
      { id: 3, name: 'Gov. School 03', activeLearners: 0 },
    ]).map(school => <article key={school.id}><span>{school.name}</span><strong>{school.activeLearners}</strong><small>{t.activeLearners}</small></article>)}</div>}
    <div className="analytics-grid">
      <article className="chart-card"><h3>{lang === 'kn' ? 'ಚಟುವಟಿಕೆ ಪೂರ್ಣಗೊಳಿಸುವಿಕೆ' : lang === 'hi' ? 'गतिविधि पूर्णता' : 'Activity completion'}</h3><div className="horizontal-bars">{gradeStats.map(item => <div className="horizontal-bar-row" key={item.grade}><span>{gradeLabel(lang, item.grade)}</span><div><i style={{ width: `${item.percent}%` }}/></div><strong>{item.percent}%</strong></div>)}</div></article>
      <article className="chart-card"><h3>{t.lessonLanguageUsage}</h3><div className="horizontal-bars">{languageStats.map(([code, label]) => {
        const count = languageViews[code] || 0;
        const percent = useDbMetrics ? officerOverview.languageShares[code] : (languageTotal ? Math.round(count / languageTotal * 100) : 0);
        return <div className="horizontal-bar-row" key={code}><span>{label}</span><div><i style={{ width: `${percent}%` }}/></div><strong>{percent}%</strong></div>;
      })}</div></article>
    </div>
    {role === 'education_officer' && (() => {
      const lowestGrade = [...gradeStats].sort((a, b) => a.percent - b.percent)[0];
      const langSharesNow = useDbMetrics
        ? officerOverview.languageShares
        : {
            en: languageTotal ? Math.round((languageViews.en || 0) / languageTotal * 100) : 0,
            kn: languageTotal ? Math.round((languageViews.kn || 0) / languageTotal * 100) : 0,
            hi: languageTotal ? Math.round((languageViews.hi || 0) / languageTotal * 100) : 0,
          };
      const lowestLangEntry = (Object.entries(langSharesNow) as [Lang, number][]).sort((a, b) => a[1] - b[1])[0];
      const lowestLangLabel = lowestLangEntry[0] === 'kn' ? 'ಕನ್ನಡ' : lowestLangEntry[0] === 'hi' ? 'हिन्दी' : 'English';
      return <>
        <div className="anomaly-radar-card">
          <strong>⚡ {lang === 'kn' ? 'ಮುನ್ನೆಚ್ಚರಿಕೆ ಮತ್ತು ಹಸ್ತಕ್ಷೇಪ ರೇಡಾರ್' : lang === 'hi' ? 'प्राथमिकता और हस्तक्षेप रडार' : 'Proactive Anomaly & Intervention Radar'}</strong>
          <small>
            {lowestGrade ? `${gradeLabel(lang, lowestGrade.grade)} has the lowest activity completion (${lowestGrade.percent}%)` : 'Monitoring all classes'} · Under-served language: <strong>{lowestLangLabel} ({lowestLangEntry[1]}%)</strong>
          </small>
        </div>
        <div className="ai-callout-card" style={{ marginTop: 14 }}>
          <div className="ai-status-row">
            <strong>✨ {lang === 'kn' ? '7-ದಿನದ ಕ್ಲಸ್ಟರ್ ಕ್ರಿಯಾ ಯೋಜನೆ' : lang === 'hi' ? '7-दिवसीय क्लस्टर कार्य योजना' : '7-Day Cluster Action Plan'}</strong>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {clusterBrief?.fromCache && <span className="source-badge">{aiT.cachedOffline}</span>}
              {(isOffline || !aiConfigured) && <button className="ai-badge-muted" onClick={onOpenAiSetup}>Requires Synced Mode + Gemini API Key</button>}
              <button
                className="secondary-btn ai-btn"
                onClick={() => {
                  const metricsSummary = JSON.stringify({
                    activeLearners,
                    completionPercent,
                    schoolsSynced: schoolsSyncedCount,
                    lowestGrade,
                    underServedLanguage: lowestLangEntry,
                    gradeStats,
                    languageShares: langSharesNow,
                  });
                  void runClusterBrief(metricsSummary);
                }}
                disabled={clusterBriefLoading}
              >
                <Sparkles size={15}/> {clusterBriefLoading ? '...' : (lang === 'kn' ? '7-ದಿನದ ಯೋಜನೆ ರಚಿಸಿ' : lang === 'hi' ? '7-दिवसीय योजना बनाएँ' : 'Generate 7-Day Cluster Action Plan')}
              </button>
            </div>
          </div>
          {clusterBriefNotice && <div className="ai-status-row"><span className="ai-badge-muted">{clusterBriefNotice}</span><button className="secondary-btn" onClick={onOpenAiSetup}>{aiT.aiSetup}</button></div>}
          {clusterBrief && <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{clusterBrief.actions.map((rec, i) => <li key={i}>{rec}</li>)}</ul>}
        </div>
      </>;
    })()}
  </section>;
}

function SubjectIcon({ subject }: { subject: Subject }) {
  const icons: Record<Subject, React.ReactNode> = {
    Mathematics: <span>➕</span>, EVS: <Leaf size={24}/>, English: <span>Aa</span>,
    Kannada: <span>ಕ</span>, Hindi: <span>अ</span>,
  };
  return <div className={`subject-icon subject-${subject.toLowerCase().replace(' ', '-')}`}>{icons[subject]}</div>;
}

export default function App() {
  const { state: store, setState: setStore, refreshFromServer, switchRole, syncNow } = useVidyaSetu();
  const [adminTab, setAdminTab] = useState(false);
  const tab = adminTab ? 'admin' : store.activeStudentTab;
  const setTab = (next: 'learn' | 'library' | 'activities' | 'vault' | 'qa' | 'admin') => {
    setAdminTab(next === 'admin');
    if (next !== 'admin') {
      setStore(prev => ({ ...prev, activeStudentTab: next }));
      if (next === 'learn') setStudentView('home');
    }
  };
  const [aiConfigured, setAiConfigured] = useState(Boolean(getDemoSessionKey()));
  const [serverAiConfigured, setServerAiConfigured] = useState(false);
  const [aiSetupOpen, setAiSetupOpen] = useState(false);
  const [demoKeyDraft, setDemoKeyDraft] = useState(() => getDemoSessionKey());
  const [readerAiText, setReaderAiText] = useState('');
  const [readerAiCached, setReaderAiCached] = useState(false);
  const [readerAiLoading, setReaderAiLoading] = useState(false);
  const [readerAiQuiz, setReaderAiQuiz] = useState<AiQuizQuestion[]>([]);
  const [readerAiQuizCached, setReaderAiQuizCached] = useState(false);
  const [readerAiQuizLoading, setReaderAiQuizLoading] = useState(false);
  const [readerAiQuizPicked, setReaderAiQuizPicked] = useState<Record<number, number>>({});
  const [readerAiQuizAwarded, setReaderAiQuizAwarded] = useState<Record<number, boolean>>({});
  const [qaAiLoadingId, setQaAiLoadingId] = useState<number | null>(null);
  const [teacherAiLoading, setTeacherAiLoading] = useState(false);
  const [teacherAiOpen, setTeacherAiOpen] = useState(false);
  const [teacherAiTopic, setTeacherAiTopic] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [readingLevel, setReadingLevel] = useState<'simpler' | 'standard' | 'challenge'>('standard');
  const [levelOverridePages, setLevelOverridePages] = useState<string[] | null>(null);
  const [challengeBonusQuestion, setChallengeBonusQuestion] = useState('');
  const [challengeClaimed, setChallengeClaimed] = useState(false);
  const [levelLoading, setLevelLoading] = useState(false);
  const [glossaryWord, setGlossaryWord] = useState<{ def: WordDefinition; tier: ExecutionTier } | null>(null);
  const [glossaryLoading, setGlossaryLoading] = useState(false);
  const [qaClusters, setQaClusters] = useState<{ clusters: QaCluster[]; tier: ExecutionTier } | null>(null);
  const [qaClusterLoading, setQaClusterLoading] = useState(false);

  useEffect(() => {
    if (store.isOffline) return;
    checkAiStatus().then((status) => {
      setAiConfigured(status.configured);
      setServerAiConfigured(status.serverConfigured);
    });
  }, [store.isOffline]);
  const [grade, setGrade] = useState<number | 'all'>(2);
  const [studentView, setStudentView] = useState<'home' | 'lessons'>('home');
  const [subject, setSubject] = useState<Subject | 'all'>('all');
  const [contentLang, setContentLang] = useState<Lang | 'bilingual' | 'all'>('all');
  const [smallestOnly, setSmallestOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [readerPage, setReaderPage] = useState(0);
  const [fontScale, setFontScale] = useState(1);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [qrLesson, setQrLesson] = useState<Lesson | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadStep, setUploadStep] = useState(1);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [uploadData, setUploadData] = useState({ title: '', grade: 1, subject: 'EVS' as Subject, language: 'en' as Lang | 'bilingual', type: 'Story' as ActivityType, prompt: '', content: '', correctAnswer: '' });
  const [toast, setToast] = useState('');
  const [questionDraft, setQuestionDraft] = useState('');
  const [expandedQuestionId, setExpandedQuestionId] = useState<number | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [activityTab, setActivityTab] = useState<'match' | 'math'>('match');
  const [activityStarted, setActivityStarted] = useState(false);
  const [activityGrade, setActivityGrade] = useState(1);
  const [leftPicked, setLeftPicked] = useState<number | null>(null);
  const [matchStatus, setMatchStatus] = useState('');
  const [matchRound, setMatchRound] = useState(0);
  const [mathAnswer, setMathAnswer] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [mathProblem, setMathProblem] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [highlightedText, setHighlightedText] = useState('');
  const speechTimer = useRef<number | null>(null);

  const t = copy[store.language];
  const aiT = aiLabels[store.language];
  const allLessons = useMemo(() => [...store.lessons.map(l => ({ ...l, teacherPick: Boolean(l.teacherPick || store.teacherPicks.includes(l.id)) })), ...store.uploads.map(u => ({
    id: u.id, title: { en: u.title, kn: u.title, hi: u.title },
    description: { en: u.content.slice(0, 100), kn: u.content.slice(0, 100), hi: u.content.slice(0, 100) },
    grade: u.grade, subject: u.subject, language: u.language, type: u.type, sizeKb: u.sizeKb,
    status: u.status === 'approved' ? 'approved' : 'pending', teacherPick: store.teacherPicks.includes(u.id), teacherCreated: true,
    content: { en: u.content.split('\n').filter(Boolean), kn: u.content.split('\n').filter(Boolean), hi: u.content.split('\n').filter(Boolean) },
    quiz: [
      { question: { en: u.prompt || 'What is the key idea?', kn: u.prompt || 'ಮುಖ್ಯ ವಿಷಯ ಯಾವುದು?', hi: u.prompt || 'मुख्य बात क्या है?' },
        options: { en: [u.correctAnswer || 'I learned it', 'I need practice', 'Ask my teacher'], kn: [u.correctAnswer || 'ಕಲಿತಿದ್ದೇನೆ', 'ಅಭ್ಯಾಸ ಬೇಕು', 'ಶಿಕ್ಷಕರನ್ನು ಕೇಳಿ'], hi: [u.correctAnswer || 'मैंने सीखा', 'अभ्यास चाहिए', 'शिक्षक से पूछें'] }, correct: 0 },
      { question: { en: 'What is a good learning habit?', kn: 'ಉತ್ತಮ ಕಲಿಕೆಯ ಅಭ್ಯಾಸ ಯಾವುದು?', hi: 'सीखने की अच्छी आदत क्या है?' },
        options: { en: ['Practice every day', 'Never read', 'Skip the activity'], kn: ['ಪ್ರತಿದಿನ ಅಭ್ಯಾಸ', 'ಓದಬೇಡಿ', 'ಚಟುವಟಿಕೆ ಬಿಡಿ'], hi: ['रोज़ अभ्यास करें', 'कभी न पढ़ें', 'गतिविधि छोड़ें'] }, correct: 0 },
    ],
  } as Lesson))], [store.lessons, store.uploads, store.teacherPicks]);
  const savedLessons = allLessons.filter(lesson => lesson.status === 'approved' && store.saved.includes(lesson.id));
  const vaultSizeKb = Math.ceil(savedLessons.reduce((total, lesson) => {
    const lessonBytes = new Blob([JSON.stringify({ title: lesson.title, description: lesson.description, content: lesson.content, quiz: lesson.quiz })]).size;
    const attachmentBytes = store.uploads.find(upload => upload.id === lesson.id)?.attachment?.size || 0;
    return total + lessonBytes + attachmentBytes;
  }, 0) / 1024);
  const continueLesson = allLessons.find(lesson => lesson.id === 1);
  const recommendedNext = useMemo(
    () => getRecommendedNext({ lessons: allLessons, grade: grade === 'all' ? 2 : grade, lang: store.language, scores: store.scores }),
    [allLessons, grade, store.language, store.scores],
  );

  function executeSmartIntent(intent: RoutedIntent) {
    const f = intent.filters || {};
    if (f.grade && f.grade >= 1 && f.grade <= 5) setGrade(f.grade);
    if (f.language && (f.language === 'en' || f.language === 'kn' || f.language === 'hi')) setContentLang(f.language);
    if (f.maxSizeKb && f.maxSizeKb <= 100) setSmallestOnly(true);
    const kw = (f.keywords || []).join(' ');
    if (kw) setQuery(kw);

    if (intent.action === 'save_to_vault') {
      const match = allLessons.find(l =>
        l.status === 'approved' &&
        (!kw || `${l.title.en} ${l.title.kn} ${l.title.hi} ${l.subject}`.toLowerCase().includes(kw.toLowerCase())),
      );
      if (match && !store.saved.includes(match.id)) toggleSaved(match.id);
      setTab('vault');
      return;
    }
    if (intent.action === 'start_quiz') {
      const match = allLessons.find(l =>
        l.status === 'approved' &&
        (!kw || `${l.title.en} ${l.description.en} ${l.subject}`.toLowerCase().includes(kw.toLowerCase())),
      );
      if (match) {
        openLesson(match);
        setQuizOpen(true);
      } else {
        setTab('activities');
      }
      return;
    }
    if (intent.action === 'ask_qa') {
      if (kw) setQuestionDraft(kw);
      setTab('qa');
      return;
    }
    if (intent.action === 'open_item') {
      const match = allLessons.find(l => String(l.id) === intent.targetId || (kw && l.title.en.toLowerCase().includes(kw.toLowerCase())));
      if (match) { openLesson(match); return; }
    }
    if (f.category === 'Storybooks' || f.category === 'Textbooks') {
      setTab('library');
      return;
    }
    setStudentView('lessons');
  }

  function handleAutoPickOfflinePack() {
    const { picked, totalKb } = autoPickOfflinePack({
      lessons: allLessons,
      savedIds: store.saved,
      grade: grade === 'all' ? 2 : grade,
      lang: store.language,
      maxTotalKb: 150,
    });
    if (picked.length === 0) {
      setToast('All top lessons are already saved in your Offline Vault!');
      return;
    }
    for (const lesson of picked) {
      if (!store.saved.includes(lesson.id)) toggleSaved(lesson.id);
    }
    setToast(`Saved ${picked.length} smart offline lessons (${totalKb} KB total)`);
  }

  async function handleWordTap(rawWord: string) {
    if (!activeLesson) return;
    const cleaned = rawWord.replace(/^[^a-zA-Z\u0C80-\u0CFF\u0900-\u097F]+|[^a-zA-Z\u0C80-\u0CFF\u0900-\u097F]+$/g, '');
    if (cleaned.length < 2) return;
    setGlossaryLoading(true);
    try {
      const res = await smartAiRouter.defineWord({
        word: cleaned,
        context: activeLesson.content[store.language][readerPage] || '',
        grade: activeLesson.grade,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setGlossaryWord({ def: res.data, tier: res.tier });
    } finally {
      setGlossaryLoading(false);
    }
  }

  async function switchReadingLevel(level: 'simpler' | 'standard' | 'challenge') {
    if (!activeLesson) return;
    setReadingLevel(level);
    setChallengeBonusQuestion('');
    setChallengeClaimed(false);
    if (level === 'standard') {
      setLevelOverridePages(null);
      return;
    }
    setLevelLoading(true);
    try {
      const res = await smartAiRouter.simplifyPassage({
        paragraphs: activeLesson.content[store.language],
        level,
        grade: activeLesson.grade,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setLevelOverridePages(res.data.paragraphs.length ? res.data.paragraphs : null);
      if (res.data.bonusQuestion) setChallengeBonusQuestion(res.data.bonusQuestion);
    } finally {
      setLevelLoading(false);
    }
  }

  async function handleScanPhoto(file: File) {
    setScanLoading(true);
    try {
      const { base64, mimeType, sizeKb } = await downscaleImageForScan(file);
      const res = await smartAiRouter.scanToLesson({
        imageBase64: base64,
        imageMimeType: mimeType,
        lang: store.language,
        grade: uploadData.grade,
        isOffline: store.isOffline,
      });
      setUploadData(prev => ({
        ...prev,
        title: res.data.title || prev.title,
        grade: res.data.grade || prev.grade,
        subject: (subjects.includes(res.data.subject) ? res.data.subject : prev.subject) as Subject,
        language: res.data.language || prev.language,
        content: res.data.paragraphs.join('\n\n') || prev.content,
        prompt: res.data.quizPrompt || prev.prompt,
        correctAnswer: res.data.correctAnswer || prev.correctAnswer,
      }));
      setToast(res.tier === 'cloud_gemini' ? `Scanned photo (${sizeKb} KB) into lesson draft!` : `Photo compressed (${sizeKb} KB) — ready to edit`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not scan photo');
    } finally {
      setScanLoading(false);
    }
  }

  async function handleClusterDoubts() {
    setQaClusterLoading(true);
    try {
      const res = await smartAiRouter.clusterQa({
        questions: store.questions,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setQaClusters({ clusters: res.data, tier: res.tier });
    } finally {
      setQaClusterLoading(false);
    }
  }

  function sendClusterSharedReply(cluster: QaCluster) {
    setStore(prev => ({
      ...prev,
      questions: prev.questions.map(q =>
        cluster.questionIds.includes(q.id) ? { ...q, reply: cluster.sharedReply, status: 'answered' } : q,
      ),
    }));
    if (!store.isOffline) {
      for (const qId of cluster.questionIds) {
        apiClient.replyQuestion(qId, cluster.sharedReply).catch(() => {});
      }
    }
    setQaClusters(prev => prev ? { ...prev, clusters: prev.clusters.filter(c => c.topic !== cluster.topic) } : null);
    setToast(`Replied to ${cluster.questionIds.length} grouped doubts!`);
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark-mode', store.theme === 'dark');
    document.documentElement.classList.toggle('dark', store.theme === 'dark');
    document.documentElement.lang = store.language;
  }, [store]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function updateStore(patch: Partial<VidyaSetuState>) { setStore(prev => ({ ...prev, ...patch })); }
  function awardStars(amount: number, completedGrade?: number) {
    setStore(prev => ({
      ...prev,
      stars: prev.stars + amount,
      activityCompletions: completedGrade === undefined ? prev.activityCompletions : {
        ...prev.activityCompletions,
        [completedGrade]: (prev.activityCompletions[completedGrade] || 0) + 1,
      },
    }));
    const activityType = activityTab === 'match' ? 'tap_to_match' : 'math_lab';
    const payload = {
      activityType,
      referenceId: `${activityType}-${completedGrade ?? activityGrade}-${Date.now()}`,
      grade: completedGrade ?? activityGrade,
      language: store.language,
      starsAwarded: amount,
    } as const;
    if (store.isOffline) {
      enqueueOutboxEvent('progress_complete', payload);
    } else {
      apiClient.completeProgress(payload).catch(() => enqueueOutboxEvent('progress_complete', payload));
    }
  }
  function toggleSaved(id: number) {
    const exists = store.saved.includes(id);
    setToast(exists ? t.removedOffline : t.savedOffline);
    setStore(prev => {
      const isSaved = prev.saved.includes(id);
      return { ...prev, saved: isSaved ? prev.saved.filter(x => x !== id) : [...prev.saved, id] };
    });
    const payload = { itemType: 'lesson', itemId: String(id), action: exists ? 'remove' : 'add' };
    if (store.isOffline) {
      enqueueOutboxEvent('vault_toggle', payload);
    } else {
      const req = exists ? apiClient.removeFromVault('lesson', id) : apiClient.saveToVault('lesson', id);
      req.catch(() => enqueueOutboxEvent('vault_toggle', payload));
    }
  }

  function toggleBookBookmark(book: LibraryBook, note = '') {
    const exists = store.savedBooks.some(b => b.book.id === book.id);
    setStore(prev => ({
      ...prev,
      savedBooks: exists
        ? prev.savedBooks.filter(b => b.book.id !== book.id)
        : [{ book, note, savedAt: new Date().toISOString() }, ...prev.savedBooks],
    }));
    const payload = { itemType: 'book', itemId: book.id, action: exists ? 'remove' : 'add' };
    if (store.isOffline) {
      enqueueOutboxEvent('vault_toggle', payload);
    } else {
      const req = exists ? apiClient.removeFromVault('book', book.id) : apiClient.saveToVault('book', book.id);
      req.catch(() => enqueueOutboxEvent('vault_toggle', payload));
    }
  }

  async function requestReaderAiExplain() {
    if (!activeLesson) return;
    setReaderAiLoading(true);
    try {
      const res = await aiClient.explainTopic({
        topic: tr(store.language, activeLesson.title),
        context: tr(store.language, activeLesson.description),
        grade: activeLesson.grade,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setReaderAiText(res.data);
      setReaderAiCached(res.fromCache);
    } catch (err) {
      setReaderAiText(err instanceof Error ? err.message : 'AI unavailable');
      setReaderAiCached(false);
    } finally {
      setReaderAiLoading(false);
    }
  }

  async function requestReaderAiQuiz() {
    if (!activeLesson) return;
    setReaderAiQuizLoading(true);
    setReaderAiQuizPicked({});
    try {
      const res = await aiClient.generateQuiz({
        title: tr(store.language, activeLesson.title),
        context: activeLesson.content[store.language].join(' '),
        grade: activeLesson.grade,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setReaderAiQuiz(res.data);
      setReaderAiQuizCached(res.fromCache);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'AI unavailable');
    } finally {
      setReaderAiQuizLoading(false);
    }
  }

  async function requestQaAiHint(questionId: number, questionText: string) {
    setQaAiLoadingId(questionId);
    try {
      const res = await aiClient.getQaHint({
        question: questionText,
        grade: grade === 'all' ? 2 : grade,
        lang: store.language,
        isOffline: store.isOffline,
      });
      setStore(prev => ({
        ...prev,
        questions: prev.questions.map(q => q.id === questionId ? { ...q, aiHint: res.data, status: q.status === 'waiting' ? 'ai_hint' : q.status } : q),
      }));
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'AI unavailable');
    } finally {
      setQaAiLoadingId(null);
    }
  }

  async function runTeacherAiDraft() {
    const topic = teacherAiTopic.trim() || uploadData.title.trim() || `${uploadData.subject} basics`;
    setTeacherAiLoading(true);
    try {
      const draftLang = uploadData.language === 'bilingual' ? store.language : uploadData.language;
      const res = await aiClient.draftLesson({
        topic,
        subject: uploadData.subject,
        grade: uploadData.grade,
        lang: draftLang,
        isOffline: store.isOffline,
      });
      setUploadData(prev => ({
        ...prev,
        title: res.data.title || prev.title,
        content: res.data.paragraphs.join('\n\n') || prev.content,
        prompt: res.data.quizPrompt || prev.prompt,
        correctAnswer: res.data.correctAnswer || prev.correctAnswer,
      }));
      setToast(res.fromCache ? 'AI lesson draft loaded from offline cache' : 'AI lesson draft ready');
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'AI draft unavailable');
    } finally {
      setTeacherAiLoading(false);
    }
  }

  async function runTeacherAiTranslate(targetLang: Lang) {
    if (!uploadData.title.trim() || !uploadData.content.trim()) { setToast(t.completeActivity); return; }
    setTeacherAiLoading(true);
    try {
      const res = await aiClient.translateLesson({
        draft: {
          title: uploadData.title,
          subtitle: uploadData.content.slice(0, 100),
          paragraphs: uploadData.content.split(/\n+/).filter(Boolean),
          quizPrompt: uploadData.prompt,
          correctAnswer: uploadData.correctAnswer,
        },
        targetLang,
        isOffline: store.isOffline,
      });
      setUploadData(prev => ({
        ...prev,
        language: targetLang,
        title: res.data.title || prev.title,
        content: res.data.paragraphs.join('\n\n') || prev.content,
        prompt: res.data.quizPrompt || prev.prompt,
        correctAnswer: res.data.correctAnswer || prev.correctAnswer,
      }));
      setToast(`Translated to ${targetLang.toUpperCase()}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'AI translate unavailable');
    } finally {
      setTeacherAiLoading(false);
    }
  }

  async function toggleConnectivity() {
    if (store.isOffline) {
      setStore(prev => ({
        ...prev,
        isOffline: false,
        uploads: prev.uploads.map(upload => ({
          ...upload,
          status: upload.status === 'queued_offline' ? 'pending_review'
            : upload.status === 'approval_queued' ? 'approved'
              : upload.status === 'rejection_queued' ? 'rejected' : upload.status,
        })),
        questions: prev.questions.map(question => question.status === 'queued' ? { ...question, status: 'waiting' } : question),
      }));
      const result = await syncNow();
      if (result.syncedCount > 0) {
        setToast(`Synced ${result.syncedCount} queued ${result.syncedCount === 1 ? 'item' : 'items'}`);
      } else {
        setToast(t.syncedToast);
      }
    } else {
      updateStore({ isOffline: true });
      setToast(t.offlineEnabled);
    }
  }

  function addQuestion() {
    const text = questionDraft.trim();
    if (!text) { setToast(t.questionRequired); return; }
    setStore(prev => ({
      ...prev,
      questions: [{ id: Date.now(), text, status: prev.isOffline ? 'queued' : 'waiting' }, ...prev.questions],
    }));
    setQuestionDraft('');
    setToast(store.isOffline ? t.questionQueued : t.questionSaved);
    const payload = { questionText: text, grade: grade === 'all' ? 2 : grade, subject: subject === 'all' ? 'General' : subject, language: store.language };
    if (store.isOffline) {
      enqueueOutboxEvent('qa_create', payload);
    } else {
      apiClient.createQuestion(payload).then(() => refreshFromServer()).catch(() => enqueueOutboxEvent('qa_create', payload));
    }
  }

  function submitReply(questionId: number) {
    const reply = (replyDrafts[questionId] || '').trim();
    if (!reply) { setToast(t.replyRequired); return; }
    setStore(prev => ({ ...prev, questions: prev.questions.map(question => question.id === questionId ? { ...question, reply, status: 'answered' } : question) }));
    setReplyDrafts(prev => ({ ...prev, [questionId]: '' }));
    setToast(t.replySent);
    if (!store.isOffline) {
      apiClient.replyQuestion(questionId, reply).then(() => refreshFromServer()).catch(() => {});
    }
  }

  async function resetDemo() {
    try { await clearAttachments(); }
    catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not clear offline attachments');
      return;
    }
    setStore(resetVidyaSetuState(INITIAL_LESSONS));
    setGrade(2); setSubject('all'); setContentLang('all'); setSmallestOnly(false); setQuery('');
    setStudentView('home');
    setAdminTab(false); setTab('learn');
    setActiveLesson(null); setQrLesson(null); setUploadOpen(false); setUploadStep(1); setAttachmentFile(null);
    setQuestionDraft(''); setReplyDrafts({}); setExpandedQuestionId(null);
    setActivityTab('match'); setActivityStarted(false); setActivityGrade(2); setMatchRound(0); setLeftPicked(null); setMatchStatus('');
    setMathProblem(0); setMathAnswer(null); setShowHint(false);
    setToast(t.resetDone);
  }

  function speak(text: string) {
    if (speechTimer.current !== null) window.clearTimeout(speechTimer.current);
    const speechApi = Reflect.get(window, 'speechSynthesis') as SpeechSynthesis | undefined;
    if (speaking) {
      speechApi?.cancel();
      setSpeaking(false);
      setHighlightedText('');
      return;
    }
    if (!speechApi) {
      setHighlightedText(text);
      setSpeaking(true);
      setToast(t.voiceFallback);
      speechTimer.current = window.setTimeout(() => { setHighlightedText(''); setSpeaking(false); }, Math.max(1800, Math.min(7000, text.length * 55)));
      return;
    }
    speechApi.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = store.language === 'kn' ? 'kn-IN' : store.language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = 0.82;
    const voices = speechApi.getVoices();
    const locale = utterance.lang.toLowerCase();
    const voice = voices.find(item => item.lang.toLowerCase() === locale) || voices.find(item => item.lang.toLowerCase().startsWith(locale.slice(0, 2)));
    if (voice) utterance.voice = voice;
    else {
      setHighlightedText(text);
      setToast(t.voiceFallback);
      speechTimer.current = window.setTimeout(() => { setHighlightedText(''); setSpeaking(false); }, Math.max(1800, Math.min(7000, text.length * 55)));
    }
    utterance.onend = () => {
      if (speechTimer.current !== null) window.clearTimeout(speechTimer.current);
      setSpeaking(false); setHighlightedText('');
    };
    setSpeaking(true);
    speechApi.speak(utterance);
  }

  const filteredLessons = useMemo(() => allLessons.filter(l =>
    l.status === 'approved' &&
    (grade === 'all' || l.grade === grade) &&
    (subject === 'all' || l.subject === subject) &&
    (contentLang === 'all' || l.language === contentLang) &&
    (!smallestOnly || l.sizeKb < 100) &&
    (!query || `${tr(store.language, l.title)} ${tr(store.language, l.description)} ${l.subject}`.toLowerCase().includes(query.toLowerCase()))
  ), [allLessons, grade, subject, contentLang, smallestOnly, query, store.language]);

  const subjectCounts = Object.fromEntries(subjects.map(item => [
    item,
    filteredLessons.filter(lesson => lesson.subject === item).length,
  ])) as Record<Subject, number>;

  function openLesson(lesson: Lesson, page = store.readerProgress[lesson.id] || 0) {
    setActiveLesson(lesson); setReaderPage(page); setQuizOpen(false); setQuizAnswers([]); setQuizSubmitted(false); setReaderAiText(''); setReaderAiCached(false); setReaderAiQuiz([]); setReaderAiQuizPicked({}); setReadingLevel('standard'); setLevelOverridePages(null); setChallengeBonusQuestion(''); setChallengeClaimed(false); setGlossaryWord(null);
    setStore(prev => ({
      ...prev,
      lessonViews: { ...prev.lessonViews, [lesson.id]: (prev.lessonViews[lesson.id] || 0) + 1 },
      languageViews: { ...prev.languageViews, [store.language]: (prev.languageViews[store.language] || 0) + 1 },
    }));
  }

  function gotoReaderPage(page: number) {
    if (!activeLesson) return;
    setReaderPage(page);
    setStore(prev => ({ ...prev, readerProgress: { ...prev.readerProgress, [activeLesson.id]: page } }));
  }

  useEffect(() => {
    const lessonId = Number(new URLSearchParams(window.location.search).get('lesson'));
    if (!lessonId) return;
    const lesson = allLessons.find(item => item.id === lessonId && item.status === 'approved');
    if (lesson) openLesson(lesson);
  }, [allLessons]);

  function downloadSheet(lesson: Lesson) {
    const title = escapeHtml(tr(store.language, lesson.title));
    const body = escapeHtml(tr(store.language, lesson.description));
    const pages = lesson.content[store.language].slice(0, 3).map(text => `<p>${escapeHtml(text)}</p>`).join('');
    const quiz = lesson.quiz.slice(0, 2).map(item =>
      `<section><strong>${escapeHtml(item.question[store.language])}</strong><ol>${item.options[store.language].map(option => `<li>${escapeHtml(option)}</li>`).join('')}</ol></section>`
    ).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font-family:Arial;max-width:700px;margin:auto;padding:24px}h1{color:#064E3B}.box{border:2px solid #064E3B;border-radius:12px;padding:16px;margin:16px 0}.line{border-bottom:1px solid #777;height:36px}</style></head><body><h1>${title}</h1><p>${body}</p><div class="box">${pages}${quiz}<strong>Activity</strong><div class="line"></div><div class="line"></div></div><p>VidyaSetu • Offline Worksheet</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `vidyasetu-${lesson.id}-worksheet.html`; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function finishQuiz() {
    if (!activeLesson || quizSubmitted) return;
    setStore(prev => {
      const alreadyCompleted = (prev.scores[activeLesson.id] || 0) > 0;
      return {
        ...prev,
        scores: { ...prev.scores, [activeLesson.id]: Math.max(prev.scores[activeLesson.id] || 0, 1) },
        stars: alreadyCompleted ? prev.stars : prev.stars + 1,
        activityCompletions: alreadyCompleted ? prev.activityCompletions : {
          ...prev.activityCompletions,
          [activeLesson.grade]: (prev.activityCompletions[activeLesson.grade] || 0) + 1,
        },
      };
    });
    setQuizSubmitted(true);
    setToast(t.starEarned);
    const payload = {
      activityType: 'lesson_quiz' as const,
      referenceId: String(activeLesson.id),
      grade: activeLesson.grade,
      language: store.language,
      starsAwarded: 1,
    };
    if (store.isOffline) {
      enqueueOutboxEvent('progress_complete', payload);
    } else {
      apiClient.completeProgress(payload).catch(() => enqueueOutboxEvent('progress_complete', payload));
    }
  }

  async function submitUpload() {
    if (!uploadData.title.trim() || !uploadData.content.trim() || !uploadData.prompt.trim() || !uploadData.correctAnswer.trim()) { setToast(t.uploadDetailsRequired); return; }
    if (attachmentFile && attachmentFile.size >= 5 * 1024 * 1024) { setToast(t.attachmentTooLarge); return; }
    const sizeKb = Math.max(1, Math.round((new Blob([uploadData.content]).size + (attachmentFile?.size || 0)) / 1024));
    const upload: PendingUpload = {
      id: Date.now(), title: uploadData.title, grade: uploadData.grade, subject: uploadData.subject,
      language: uploadData.language, type: uploadData.type, content: uploadData.content,
      prompt: uploadData.prompt, correctAnswer: uploadData.correctAnswer,
      sizeKb, status: store.role === 'education_officer' ? 'approved' : store.isOffline ? 'queued_offline' : 'pending_review', author: 'Primary Teacher', createdAt: new Date().toISOString(),
      ...(attachmentFile ? { attachment: { name: attachmentFile.name, size: attachmentFile.size, type: attachmentFile.type } } : {}),
    };
    if (attachmentFile) {
      try { await saveAttachment(upload.id, attachmentFile); }
      catch (error) {
        setToast(error instanceof Error ? error.message : 'Could not save attachment offline');
        return;
      }
    }
    setStore(prev => ({ ...prev, uploads: [upload, ...prev.uploads] }));
    setUploadStep(4);
    setToast(upload.status === 'approved' ? t.uploadPublishedToast : upload.status === 'queued_offline' ? t.uploadQueuedToast : t.uploadSubmittedToast);

    const outboxPayload = {
      title: uploadData.title,
      grade: uploadData.grade,
      subject: uploadData.subject,
      language: uploadData.language,
      type: uploadData.type,
      content: uploadData.content,
      prompt: uploadData.prompt,
      correctAnswer: uploadData.correctAnswer,
      fileName: attachmentFile?.name,
    };
    if (store.isOffline) {
      enqueueOutboxEvent('upload_submit', outboxPayload);
    } else {
      try {
        if (attachmentFile) {
          const fd = new FormData();
          fd.append('title', uploadData.title);
          fd.append('grade', String(uploadData.grade));
          fd.append('subject', uploadData.subject);
          fd.append('language', uploadData.language);
          fd.append('type', uploadData.type);
          fd.append('content', uploadData.content);
          fd.append('prompt', uploadData.prompt);
          fd.append('correctAnswer', uploadData.correctAnswer);
          fd.append('file', attachmentFile);
          await apiClient.submitUpload(fd);
        } else {
          await apiClient.submitUpload(outboxPayload);
        }
        await refreshFromServer();
      } catch {
        enqueueOutboxEvent('upload_submit', outboxPayload);
      }
    }
  }

  function advanceUpload() {
    if (uploadStep === 1 && !uploadData.title.trim()) { setToast(t.enterTitle); return; }
    if (uploadStep === 2 && (!uploadData.prompt.trim() || !uploadData.content.trim() || !uploadData.correctAnswer.trim())) {
      setToast(t.completeActivity);
      return;
    }
    setUploadStep(step => step + 1);
  }

  function startAnotherUpload() {
    setUploadData({ title: '', grade: 1, subject: 'EVS', language: 'en', type: 'Story', prompt: '', content: '', correctAnswer: '' });
    setAttachmentFile(null);
    setUploadStep(1);
  }

  const visiblePending = store.uploads.filter(u => ['pending', 'pending_review', 'queued_offline', 'approval_queued', 'rejection_queued'].includes(u.status));

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand brand-home" onClick={() => { void switchRole('student'); setTab('learn'); }} aria-label="VidyaSetu home"><div className="brand-mark"><BookOpen size={22} strokeWidth={2}/></div><div><strong>VidyaSetu</strong><small>DIGITAL LIBRARY</small></div></button>
        <div className="top-actions">
          <div className="language-switch" aria-label="Language">
            {(['en', 'kn', 'hi'] as Lang[]).map(l => (
              <button key={l} className={store.language === l ? 'active' : ''} onClick={() => updateStore({ language: l })}>
                {l === 'en' ? 'EN' : l === 'kn' ? 'ಕ' : 'हि'}
              </button>
            ))}
          </div>
          <button className={`network-pill ${store.isOffline ? 'offline' : 'online'}`} onClick={toggleConnectivity}>
            <span>•</span> {store.isOffline ? t.offlineMode : t.synced}
          </button>
          <button className="icon-btn" onClick={() => setAiSetupOpen(true)} aria-label="AI Setup" title="Gemini AI Setup">
            <Sparkles size={19}/>
          </button>
          <button className="icon-btn" onClick={() => updateStore({ theme: store.theme === 'light' ? 'dark' : 'light' })} aria-label="Toggle theme">
            {store.theme === 'light' ? <Moon size={20}/> : <Sun size={20}/>}
          </button>
        </div>
      </header>

      <div className="rolebar">
        <span className="role-label">{t.role}</span>
        {([
          ['student', t.student], ['teacher', t.teacher], ['school_admin', t.schoolAdmin], ['education_officer', t.officer]
        ] as [Role, string][]).map(([role, label]) =>
          <button key={role} className={store.role === role ? 'active' : ''} onClick={() => { void switchRole(role); if (role === 'school_admin' || role === 'education_officer') setTab('admin'); else setTab('learn'); }}>
            {role === 'student' ? <Heart size={16}/> : role === 'teacher' ? <Upload size={16}/> : <ShieldCheck size={16}/>} {label}
          </button>
        )}
      </div>

      {store.role === 'student' && <nav className="bottom-nav" aria-label="Main navigation">
        <button className={tab === 'learn' ? 'active' : ''} onClick={() => setTab('learn')}><BookOpen size={21}/><span>{t.learn}</span></button>
        <button className={tab === 'library' ? 'active' : ''} onClick={() => setTab('library')}><Library size={21}/><span>{store.language === 'kn' ? 'ಗ್ರಂಥಾಲಯ' : store.language === 'hi' ? 'पुस्तकालय' : 'Library'}</span></button>
        <button className={tab === 'activities' ? 'active' : ''} onClick={() => setTab('activities')}><Calculator size={21}/><span>{t.activities}</span></button>
        <button className={tab === 'vault' ? 'active' : ''} onClick={() => setTab('vault')}><WifiOff size={21}/><span>{t.vault} ({store.saved.length + store.savedBooks.length})</span></button>
        <button className={tab === 'qa' ? 'active' : ''} onClick={() => setTab('qa')}><MessageSquare size={21}/><span>{t.qa}</span></button>
      </nav>}

      <main>
        {tab === 'learn' && store.role === 'student' && studentView === 'home' && (
          <div className="student-home">
            <section className="student-intro">
              <span className="eyebrow">{t.introEyebrow}</span>
              <h1>{t.title}</h1>
              <p>{t.subtitle}</p>
              <div className="student-badges">
                <span><Star size={15} fill="currentColor"/> {store.stars} {t.stars}</span>
                <span><Award size={15}/> {store.streak} {t.streak}</span>
              </div>
            </section>

            <SmartCommandBar
              lang={store.language}
              isOffline={store.isOffline}
              onExecuteIntent={executeSmartIntent}
              onUndo={() => { setGrade(2); setSubject('all'); setContentLang('all'); setSmallestOnly(false); setQuery(''); setStudentView('home'); }}
            />

            {recommendedNext.length > 0 && (
              <section className="recommended-strip">
                <div className="section-heading">
                  <div>
                    <span>{store.language === 'kn' ? 'ನಿಮಗಾಗಿ ಶಿಫಾರಸು' : store.language === 'hi' ? 'आपके लिए सुझाव' : 'ADAPTIVE FOR YOU'}</span>
                    <h2>{store.language === 'kn' ? 'ಮುಂದೆ ಕಲಿಯಲು ಸೂಕ್ತ ಪಾಠಗಳು' : store.language === 'hi' ? 'आगे पढ़ने के लिए सुझाव' : 'Recommended Next'}</h2>
                  </div>
                </div>
                <div className="recommended-grid">
                  {recommendedNext.map(({ lesson, reason }) => (
                    <button key={lesson.id} className="recommended-card" onClick={() => openLesson(lesson)}>
                      <span className="source-badge" style={{ justifySelf: 'start' }}>✨ {reason}</span>
                      <strong>{tr(store.language, lesson.title)}</strong>
                      <small className="muted">{gradeLabel(store.language, lesson.grade)} · {subjectLabel(store.language, lesson.subject)}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {continueLesson && <section className="continue-hero">
              <div className="continue-copy">
                <span>{t.continueTitle}</span>
                <h2>{tr(store.language, continueLesson.title)}</h2>
                <p>{gradeLabel(store.language, continueLesson.grade)} · {subjectLabel(store.language, continueLesson.subject)} · {Math.min(4, (store.readerProgress[continueLesson.id] || 0) + 1)} / 4</p>
                <div className="continue-progress"><i style={{ width: `${Math.min(100, ((store.readerProgress[continueLesson.id] || 0) + 1) * 25)}%` }}/></div>
                <button className="continue-button" onClick={() => openLesson(continueLesson)}><Play size={16} fill="currentColor"/> {t.keepLearning}</button>
              </div>
              <div className="progress-steps">{[1, 2, 3, 4].map((step, index) => <button key={step} className={`step-${step} ${(store.readerProgress[continueLesson.id] || 0) >= step - 1 ? 'done' : ''}`} onClick={() => openLesson(continueLesson, step - 1)}>{step}</button>)}</div>
            </section>}

            <section className="student-discovery">
              <div className="grade-row">
                <span>{t.chooseGrade}</span>
                {grades.map(item => <button key={item} className={grade === item ? 'active' : ''} onClick={() => { setGrade(item); setSubject('all'); setStudentView('lessons'); }}>{gradeLabel(store.language, item)}</button>)}
              </div>

              <div className="filter-box">
                <strong>{t.chooseLanguageSize}</strong>
                <div className="filter-pills" aria-label={t.chooseLanguageSize}>
                  <button className={contentLang === 'all' ? 'active' : ''} onClick={() => setContentLang('all')}>{t.all}</button>
                  <button className={contentLang === 'en' ? 'active' : ''} onClick={() => setContentLang('en')}>English</button>
                  <button className={contentLang === 'kn' ? 'active' : ''} onClick={() => setContentLang('kn')}>ಕನ್ನಡ</button>
                  <button className={contentLang === 'hi' ? 'active' : ''} onClick={() => setContentLang('hi')}>हिन्दी</button>
                  <button className={contentLang === 'bilingual' ? 'active' : ''} onClick={() => setContentLang('bilingual')}>{store.language === 'kn' ? 'ದ್ವಿಭಾಷೆ' : store.language === 'hi' ? 'द्विभाषी' : 'Bilingual'}</button>
                  <button className={`smallest-pill ${smallestOnly ? 'active' : ''}`} onClick={() => setSmallestOnly(value => !value)}>⚡ {t.smallest}</button>
                </div>
              </div>

              <div className="section-heading"><div><span>{t.learningEyebrow}</span><h2>{t.exploreSubjects}</h2></div></div>
              <div className="subject-grid">
                {subjects.map(item => <button className={`subject-card subject-card-${item.toLowerCase().replace(' ', '-')}`} key={item} onClick={() => { setSubject(item); setStudentView('lessons'); }}>
                  <SubjectIcon subject={item}/>
                  <strong>{subjectLabel(store.language, item)}</strong>
                  <span>{subjectCounts[item]} {t.lessonsCount}</span>
                </button>)}
              </div>
            </section>
          </div>
        )}

        {tab === 'learn' && store.role === 'student' && studentView === 'lessons' && (
          <section className="lesson-list-page">
            <button className="back-pill" onClick={() => { setStudentView('home'); setSubject('all'); }}>{`‹ ${t.listBack}`}</button>
            <div className="section-heading"><div><span>{subject === 'all' ? `${grade === 'all' ? t.all : gradeLabel(store.language, grade)} / ${t.classLessons}` : `${grade === 'all' ? t.all : gradeLabel(store.language, grade)} / ${subjectLabel(store.language, subject)}`}</span><h1>{t.findLesson}</h1><p>{t.findLessonSub}</p></div><small>{filteredLessons.length} {t.lessonsCount}</small></div>
            <div className="search-box lesson-search"><Search size={19}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={t.search}/></div>
            <div className="grade-row">
              <span>{t.chooseGrade}</span><button className={grade === 'all' ? 'active' : ''} onClick={() => setGrade('all')}>{t.all}</button>
              {grades.map(item => <button key={item} className={grade === item ? 'active' : ''} onClick={() => setGrade(item)}>{gradeLabel(store.language, item)}</button>)}
            </div>
            <div className="filter-box">
              <strong>{t.chooseLanguageSize}</strong>
              <div className="filter-pills" aria-label={t.chooseLanguageSize}>
                <button className={contentLang === 'all' ? 'active' : ''} onClick={() => setContentLang('all')}>{t.all}</button>
                <button className={contentLang === 'en' ? 'active' : ''} onClick={() => setContentLang('en')}>English</button>
                <button className={contentLang === 'kn' ? 'active' : ''} onClick={() => setContentLang('kn')}>ಕನ್ನಡ</button>
                <button className={contentLang === 'hi' ? 'active' : ''} onClick={() => setContentLang('hi')}>हिन्दी</button>
                <button className={smallestOnly ? 'active smallest-pill' : 'smallest-pill'} onClick={() => setSmallestOnly(value => !value)}>⚡ {t.smallest}</button>
              </div>
            </div>
            <div className="lesson-grid">
              {filteredLessons.map(lesson => <article className="lesson-list-card" key={lesson.id}>
                <div className="lesson-list-badges"><span>{lesson.language === 'bilingual' ? 'Bilingual' : lesson.language === 'en' ? 'English' : lesson.language === 'kn' ? 'ಕನ್ನಡ' : 'हिन्दी'}</span><span>{lesson.sizeKb} KB</span></div>
                <strong>{tr(store.language, lesson.title)}</strong>
                <p>{tr(store.language, lesson.description)}</p>
                <button className="primary-btn" onClick={() => openLesson(lesson)}><Play size={16} fill="currentColor"/> {t.open}</button>
              </article>)}
            </div>
            {filteredLessons.length === 0 && <div className="empty-state"><BookOpen size={34}/><p>{t.noSaved}</p></div>}
          </section>
        )}

        {tab === 'learn' && store.role === 'teacher' && (
          <section className="teacher-workspace">
            <div className="section-heading"><div><span>TEACHER WORKSPACE</span><h1>{t.upload}</h1><p>{t.workspaceSubtitle}</p></div></div>
            <div className="teacher-upload-card"><div className="preview-visual"><Upload size={30}/></div><div><h2>{t.titleLabel}</h2><p>{t.workspaceSubtitle}</p><button className="primary-btn" onClick={() => setUploadOpen(true)}><Upload size={17}/>{t.upload}</button></div></div>
            <h2>{t.pendingUploads}</h2>
            <div className="pending-list">{store.uploads.filter(upload => upload.author === 'Primary Teacher').map(upload => <article className="pending-row" key={upload.id}><div><strong>{upload.title}</strong><small>{gradeLabel(store.language, upload.grade)} · {subjectLabel(store.language, upload.subject)} · {upload.sizeKb} KB</small></div><span className="question-status waiting">{upload.status.replaceAll('_', ' ')}</span></article>)}</div>
          </section>
        )}

        {tab === 'library' && store.role === 'student' && (
          <LibraryView
            lang={store.language}
            isOffline={store.isOffline}
            aiConfigured={aiConfigured}
            lessons={allLessons}
            savedBooks={store.savedBooks}
            onOpenLesson={openLesson}
            onToggleBookmark={toggleBookBookmark}
            onSpeak={speak}
            onAwardStar={(g) => awardStars(1, g)}
            onOpenAiSetup={() => setAiSetupOpen(true)}
            onToast={setToast}
          />
        )}

        {tab === 'activities' && (
          <section className="activities-page">
            {!activityStarted ? <>
              <div className="section-heading"><div><span>{t.activitiesEyebrow} / {gradeLabel(store.language, activityGrade)}</span><h1>{t.activities}</h1><p>{t.gamePractice}</p></div></div>
              <label className="activity-grade">{t.classSubject} <select value={activityGrade} onChange={event => setActivityGrade(Number(event.target.value))}>{grades.map(item => <option key={item} value={item}>{gradeLabel(store.language, item)}</option>)}</select></label>
              <div className="activity-hub">
                <article className="activity-hub-card fruit-game"><span className="tag-row"><span>{subjectLabel(store.language, 'Kannada')}</span></span><h2>{t.match}</h2><p>{t.tapMatchDescription}</p><button className="primary-btn" onClick={() => { setActivityTab('match'); setMatchStatus(''); setLeftPicked(null); setActivityStarted(true); }}><Play size={16} fill="currentColor"/> {t.start}</button></article>
                <article className="activity-hub-card math-game"><span className="tag-row"><span>{subjectLabel(store.language, 'Mathematics')}</span></span><h2>{t.math}</h2><p>{t.mathDescription}</p><button className="primary-btn" onClick={() => { setActivityTab('math'); setMathProblem(0); setMathAnswer(null); setActivityStarted(true); }}><Play size={16} fill="currentColor"/> {t.start}</button></article>
              </div>
            </> : <>
              <button className="back-pill" onClick={() => setActivityStarted(false)}>‹ {t.activities}</button>
              <div className="section-heading"><div><span>{activityTab === 'match' ? t.wordGame : 'MATH LAB'} / {gradeLabel(store.language, activityGrade)}</span><h1>{activityTab === 'match' ? t.match : (store.language === 'kn' ? 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸಿ' : store.language === 'hi' ? 'आम गिनें' : 'How many mangoes?')}</h1><p>{activityTab === 'match' ? t.tapMatchDescription : t.mathDescription}</p></div></div>
              {activityTab === 'match' ? <MatchGame grade={activityGrade} lang={store.language} setLanguage={language => updateStore({ language })} t={t} round={matchRound} setRound={setMatchRound} leftPicked={leftPicked} setLeftPicked={setLeftPicked} status={matchStatus} setStatus={setMatchStatus} speak={speak} awardStars={awardStars} onMoreActivities={() => setActivityStarted(false)}/> :
                <MathLab grade={activityGrade} lang={store.language} t={t} problem={mathProblem} setProblem={setMathProblem} answer={mathAnswer} setAnswer={setMathAnswer} hint={showHint} setHint={setShowHint} awardStars={awardStars} onMoreActivities={() => setActivityStarted(false)}/>}
            </>}
          </section>
        )}

        {tab === 'vault' && (
          <section>
            <div className="section-heading">
              <div><span>{t.vaultEyebrow}</span><h2>{t.myVault}</h2></div>
              <button className="secondary-btn ai-btn" onClick={handleAutoPickOfflinePack}>
                <Sparkles size={15}/> {store.language === 'kn' ? 'ಆಫ್ಲೈನ್ ಪ್ಯಾಕ್ ಸ್ವಯಂ ಆರಿಸಿ (<150 KB)' : store.language === 'hi' ? 'ऑफ़लाइन पैक स्वतः चुनें (<150 KB)' : 'Auto-Pick Offline Pack (<150 KB)'}
              </button>
            </div>
            <p className="muted">{t.vaultSub} <strong>{savedLessons.length} saved lessons · {store.savedBooks.length} bookmarked books · {vaultSizeKb} KB on this device</strong></p>
            {savedLessons.length === 0 && store.savedBooks.length === 0 ? <div className="empty-state"><WifiOff size={38}/><h3>{t.noSaved}</h3></div> : <>
              {savedLessons.length > 0 && <div className="lesson-grid">{savedLessons.map(l => (
                <article className="lesson-card" key={l.id}>
                  <div className={`lesson-visual visual-${l.subject.toLowerCase()}`}><SubjectIcon subject={l.subject}/></div>
                  <div className="lesson-body"><h3>{tr(store.language, l.title)}</h3><p>{tr(store.language, l.description)}</p>
                    <div className="lesson-actions"><button className="primary-btn" onClick={() => openLesson(l)}><Play size={17}/> {t.open}</button><button className="secondary-btn" onClick={() => downloadSheet(l)}><Download size={17}/> {t.html}</button><button className="secondary-btn" onClick={() => toggleSaved(l.id)}>{t.remove}</button></div>
                  </div>
                </article>
              ))}</div>}
              {store.savedBooks.length > 0 && <div className="vault-bookmarks">
                <h3>{store.language === 'kn' ? 'ಉಳಿಸಿದ ಗ್ರಂಥಾಲಯ ಪುಸ್ತಕಗಳು' : store.language === 'hi' ? 'सहेजी गई पुस्तकालय पुस्तकें' : 'Bookmarked Library Books'}</h3>
                <div className="library-grid">{store.savedBooks.map(({ book, note }) => (
                  <article className="library-card" key={book.id} style={{ cursor: 'default' }}>
                    <div className="library-card-body">
                      <div className="library-badges"><span className="source-badge">{book.source}</span><span className={`access-badge ${book.accessType}`}>{book.accessType === 'offline' ? 'Read Offline' : 'Web Access ↗️'}</span></div>
                      <h3>{book.titleLocalized?.[store.language] || book.title}</h3>
                      <small className="library-author">{book.author}</small>
                      <p>{book.descriptionLocalized?.[store.language] || book.description}</p>
                      {note && <p className="ai-callout-card"><strong>Note:</strong> {note}</p>}
                      <div className="lesson-actions">
                        <button className="primary-btn" onClick={() => {
                          if (book.accessType === 'offline' && book.lessonId) {
                            const found = allLessons.find(l => l.id === book.lessonId);
                            if (found) { openLesson(found); return; }
                          }
                          if (/^https?:\/\//i.test(book.readUrl)) window.open(book.readUrl, '_blank', 'noopener,noreferrer');
                        }}><ExternalLink size={15}/> {book.accessType === 'offline' ? t.open : (store.language === 'kn' ? 'ತೆರೆಯಿರಿ ↗️' : store.language === 'hi' ? 'खोलें ↗️' : 'Open ↗️')}</button>
                        <button className="secondary-btn" onClick={() => toggleBookBookmark(book)}>{t.remove}</button>
                      </div>
                    </div>
                  </article>
                ))}</div>
              </div>}
            </>}
          </section>
        )}

        {tab === 'qa' && (
          <section className="qa-page">
            <div className="section-heading">
              <div><span>{t.qaEyebrow}</span><h2>{t.qa}</h2></div>
              {store.role === 'teacher' && (
                <button className="secondary-btn ai-btn" onClick={handleClusterDoubts} disabled={qaClusterLoading}>
                  <Sparkles size={15}/> {qaClusterLoading ? '...' : (store.language === 'kn' ? 'ಸಮಾನ ಪ್ರಶ್ನೆಗಳನ್ನು ಗುಂಪಿಸಿ' : store.language === 'hi' ? 'समान प्रश्न समूहित करें' : 'Cluster Similar Doubts')}
                </button>
              )}
            </div>
            {store.role === 'teacher' && qaClusters && qaClusters.clusters.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                {qaClusters.clusters.map(cluster => (
                  <div className="cluster-doubt-card" key={cluster.topic}>
                    <div className="ai-status-row">
                      <strong>✨ {cluster.questionIds.length} similar doubts about {cluster.topic}</strong>
                      <span className="source-badge">{qaClusters.tier === 'cloud_gemini' ? 'Gemini AI' : 'Smart Local Mode'}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13 }}>{cluster.sharedReply}</p>
                    <button className="primary-btn" style={{ justifySelf: 'start' }} onClick={() => sendClusterSharedReply(cluster)}>
                      ✨ Send Shared Reply to All ({cluster.questionIds.length})
                    </button>
                  </div>
                ))}
              </div>
            )}
            <form className="question-form" onSubmit={e => { e.preventDefault(); addQuestion(); }}>
              <label htmlFor="question-draft">{t.askPrompt}</label>
              <textarea id="question-draft" rows={3} value={questionDraft} onChange={e => setQuestionDraft(e.target.value)} placeholder={t.askPrompt}/>
              <button className="primary-btn" type="submit">+ {t.saveQuestion}</button>
            </form>
            <div className="question-list">{store.questions.map(question => (
              <article className="question-card" key={question.id}>
                <button className="question-title" onClick={() => setExpandedQuestionId(expandedQuestionId === question.id ? null : question.id)}>
                  <strong>{question.text}</strong>
                  <span className={`question-status ${question.status}`}>{question.status === 'answered' ? t.teacherAnswered : question.status === 'queued' ? t.queuedOffline : t.waitingReply}</span>
                </button>
                {expandedQuestionId === question.id && question.reply && <p className="question-reply"><UserCheck size={17}/>{question.reply}</p>}
                {expandedQuestionId === question.id && question.aiHint && (
                  <div className="ai-callout-card">
                    <span className="source-badge" style={{ justifySelf: 'start' }}>✨ {aiT.aiHelperPending}</span>
                    <p>{question.aiHint}</p>
                  </div>
                )}
                {expandedQuestionId === question.id && question.status !== 'answered' && !question.aiHint && (
                  <div className="ai-toolbar-row">
                    <button className="secondary-btn ai-btn" onClick={() => requestQaAiHint(question.id, question.text)} disabled={qaAiLoadingId === question.id}>
                      <Sparkles size={15}/> {qaAiLoadingId === question.id ? '...' : aiT.getAiHint}
                    </button>
                    {(store.isOffline || !aiConfigured) && <button className="ai-badge-muted" onClick={() => setAiSetupOpen(true)}>Requires Synced Mode + Gemini API Key</button>}
                  </div>
                )}
                {expandedQuestionId === question.id && store.role === 'teacher' && question.status !== 'answered' && <div className="teacher-reply-form">
                  <label htmlFor={`reply-${question.id}`}>{store.language === 'kn' ? 'ಶಿಕ್ಷಕರ ಉತ್ತರ' : store.language === 'hi' ? 'शिक्षक का जवाब' : 'Teacher reply'}</label>
                  <textarea id={`reply-${question.id}`} rows={2} value={replyDrafts[question.id] || ''} onChange={event => setReplyDrafts(prev => ({ ...prev, [question.id]: event.target.value }))} placeholder={store.language === 'kn' ? 'ಉತ್ತರ ಬರೆಯಿರಿ…' : store.language === 'hi' ? 'अपना जवाब लिखें…' : 'Write a helpful reply…'}/>
                  <button className="secondary-btn" onClick={() => submitReply(question.id)}>{store.language === 'kn' ? 'ಉತ್ತರ ಕಳುಹಿಸಿ' : store.language === 'hi' ? 'जवाब भेजें' : 'Send reply'}</button>
                </div>}
              </article>
            ))}</div>
          </section>
        )}

        {tab === 'admin' && (
          <AdminPanel role={store.role} lang={store.language} t={t} lessons={allLessons} pending={visiblePending} isOffline={store.isOffline} aiConfigured={aiConfigured} scores={store.scores} lessonViews={store.lessonViews} languageViews={store.languageViews} activityCompletions={store.activityCompletions}
            officerOverview={store.officerOverview}
            onOpenAiSetup={() => setAiSetupOpen(true)}
            approve={id => {
              setStore(prev => ({ ...prev, uploads: prev.uploads.map(u => u.id === id ? { ...u, status: prev.isOffline ? 'approval_queued' : 'approved' } : u) }));
              if (store.isOffline) enqueueOutboxEvent('admin_review', { lessonId: id, status: 'published' });
              else apiClient.reviewAdminUpload(id, { status: 'published' }).then(() => refreshFromServer()).catch(() => enqueueOutboxEvent('admin_review', { lessonId: id, status: 'published' }));
            }}
            reject={id => {
              setStore(prev => ({ ...prev, uploads: prev.uploads.map(u => u.id === id ? { ...u, status: prev.isOffline ? 'rejection_queued' : 'rejected' } : u) }));
              if (store.isOffline) enqueueOutboxEvent('admin_review', { lessonId: id, status: 'rejected' });
              else apiClient.reviewAdminUpload(id, { status: 'rejected' }).then(() => refreshFromServer()).catch(() => enqueueOutboxEvent('admin_review', { lessonId: id, status: 'rejected' }));
            }}
            togglePick={id => {
              const nextPick = !store.teacherPicks.includes(id);
              setStore(prev => ({ ...prev, teacherPicks: prev.teacherPicks.includes(id) ? prev.teacherPicks.filter(x => x !== id) : [...prev.teacherPicks, id] }));
              if (!store.isOffline) apiClient.reviewAdminUpload(id, { isTeacherPick: nextPick }).then(() => refreshFromServer()).catch(() => {});
            }}
            verifiedTeachers={store.verifiedTeachers}
            toggleVerifiedTeacher={name => setStore(prev => ({ ...prev, verifiedTeachers: prev.verifiedTeachers.includes(name) ? prev.verifiedTeachers.filter(x => x !== name) : [...prev.verifiedTeachers, name] }))}/>
        )}
      </main>

      {activeLesson && (
        <Modal title={tr(store.language, activeLesson.title)} onClose={() => setActiveLesson(null)} wide closeLabel={store.language === 'kn' ? 'ಮುಚ್ಚಿ' : store.language === 'hi' ? 'बंद करें' : 'Close'}>
          <div className="reader-progress"><div style={{ width: `${quizSubmitted ? 100 : ((readerPage + 1) / (activeLesson.content[store.language].length + activeLesson.quiz.length)) * 100}%` }}/></div>
          <div className="reader-toolbar">
            <button className="secondary-btn" onClick={() => setActiveLesson(null)}>‹ {t.back}</button>
            <button className={`secondary-btn ${speaking ? 'speaking-highlight' : ''}`} onClick={() => speak(`${tr(store.language, activeLesson.title)}. ${activeLesson.content[store.language].join(' ')}`)}>{speaking ? <><Volume2 size={18}/> {t.stop}</> : <><Volume2 size={18}/> {t.listen}</>}</button>
            <div className="font-controls"><button className={fontScale === 1 ? 'active' : ''} onClick={() => setFontScale(1)}>A</button><button className={fontScale === 1.25 ? 'active' : ''} onClick={() => setFontScale(1.25)}>A+</button><button className={fontScale === 1.5 ? 'active' : ''} onClick={() => setFontScale(1.5)}>A++</button></div>
            <button className="secondary-btn" onClick={() => toggleSaved(activeLesson.id)}><WifiOff size={17}/>{store.saved.includes(activeLesson.id) ? t.saved : t.save}</button>
            <button className="secondary-btn" onClick={() => downloadSheet(activeLesson)}><Download size={18}/> {t.html}</button>
            <button className="secondary-btn" onClick={() => setQrLesson(activeLesson)}><QrCode size={18}/> {t.qr}</button>
            <div className="level-switcher" aria-label="Reading level">
              {(['simpler', 'standard', 'challenge'] as const).map(lvl => (
                <button key={lvl} className={readingLevel === lvl ? 'active' : ''} onClick={() => void switchReadingLevel(lvl)} disabled={levelLoading}>
                  {lvl === 'simpler'
                    ? (store.language === 'kn' ? 'ಸರಳ' : store.language === 'hi' ? 'सरल' : 'Simpler')
                    : lvl === 'standard'
                      ? (store.language === 'kn' ? 'ಸಾಮಾನ್ಯ' : store.language === 'hi' ? 'सामान्य' : 'Standard')
                      : (store.language === 'kn' ? 'ಸವಾಲು' : store.language === 'hi' ? 'चुनौती' : 'Challenge')}
                </button>
              ))}
            </div>
            <button className="secondary-btn ai-btn" onClick={requestReaderAiExplain} disabled={readerAiLoading}><Sparkles size={16}/> {readerAiLoading ? '...' : aiT.explainSimply}</button>
            <button className="secondary-btn ai-btn" onClick={requestReaderAiQuiz} disabled={readerAiQuizLoading}><Sparkles size={16}/> {readerAiQuizLoading ? '...' : aiT.generateQuiz}</button>
          </div>
          {(glossaryLoading || glossaryWord) && (
            <div className="word-glossary-popover">
              {glossaryLoading ? <small>Looking up word...</small> : glossaryWord && <>
                <div className="ai-status-row">
                  <strong>📖 {glossaryWord.def.word}</strong>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="source-badge">{glossaryWord.tier === 'cloud_gemini' ? 'Gemini AI' : glossaryWord.tier === 'cache' ? 'Cached' : 'Smart Local Mode'}</span>
                    <button className="secondary-btn" onClick={() => speak(`${glossaryWord.def.word}. ${glossaryWord.def.meaning}`)}><Volume2 size={14}/> {store.language === 'kn' ? 'ಪದ ಕೇಳಿ' : store.language === 'hi' ? 'शब्द सुनें' : 'Hear Word'}</button>
                    <button className="icon-clear-btn" onClick={() => setGlossaryWord(null)} aria-label="Close"><X size={15}/></button>
                  </div>
                </div>
                <p style={{ margin: 0 }}>{glossaryWord.def.meaning}</p>
                <small className="muted">{glossaryWord.def.example}</small>
              </>}
            </div>
          )}
          {readerAiText && (
            <div className="ai-callout-card" style={{ marginBottom: 10 }}>
              <div className="ai-status-row">
                <strong>✨ {aiT.explainSimply}</strong>
                {readerAiCached && <span className="source-badge">{aiT.cachedOffline}</span>}
                {!readerAiCached && !aiConfigured && <button className="secondary-btn" onClick={() => setAiSetupOpen(true)}>{aiT.aiSetup}</button>}
              </div>
              <p>{readerAiText}</p>
            </div>
          )}
          {readerAiQuiz.length > 0 && (
            <div className="ai-quiz-box" style={{ marginBottom: 12 }}>
              {readerAiQuizCached && <span className="source-badge" style={{ justifySelf: 'start' }}>{aiT.cachedOffline}</span>}
              {readerAiQuiz.map((q, idx) => {
                const picked = readerAiQuizPicked[idx];
                return (
                  <div className="ai-quiz-item" key={idx}>
                    <strong>Q{idx + 1}. {q.question}</strong>
                    <div className="filter-pills">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = picked === optIdx;
                        const isCorrect = optIdx === q.correctIndex;
                        const cls = picked === undefined ? '' : isSelected && isCorrect ? 'active' : isSelected && !isCorrect ? 'wrong-pill' : isCorrect ? 'active' : '';
                        return (
                          <button
                            key={optIdx}
                            className={cls}
                            onClick={() => {
                              const nextPicked = { ...readerAiQuizPicked, [idx]: optIdx };
                              setReaderAiQuizPicked(nextPicked);
                              if (!readerAiQuizAwarded[activeLesson.id] && Object.keys(nextPicked).length === readerAiQuiz.length) {
                                setReaderAiQuizAwarded(prev => ({ ...prev, [activeLesson.id]: true }));
                                awardStars(1, activeLesson.grade);
                                setToast(t.starEarned);
                              }
                            }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {picked !== undefined && q.explanation && <small className="muted">{picked === q.correctIndex ? '✓ ' : '• '}{q.explanation}</small>}
                  </div>
                );
              })}
            </div>
          )}
          <div className={`reader-content ${highlightedText ? 'speaking-highlight' : ''}`} style={{ fontSize: `${fontScale}rem` }}>
            {(() => {
              const activePages = levelOverridePages || activeLesson.content[store.language === 'kn' ? 'kn' : store.language === 'hi' ? 'hi' : 'en'];
              const text = activePages[readerPage] || activePages[0] || '';
              return text.split(/(\s+)/).map((token, idx) =>
                /\s+/.test(token) ? <React.Fragment key={idx}>{token}</React.Fragment> : (
                  <span key={idx} className="tappable-word" onClick={() => void handleWordTap(token)} title="Tap for meaning">
                    {token}
                  </span>
                ),
              );
            })()}
          </div>
          {challengeBonusQuestion && (
            <div className="ai-callout-card" style={{ marginBottom: 10 }}>
              <strong>🏆 {challengeBonusQuestion}</strong>
              <button
                className="secondary-btn"
                disabled={challengeClaimed}
                onClick={() => { setChallengeClaimed(true); awardStars(1, activeLesson.grade); setToast('+1 bonus star earned!'); }}
              >
                {challengeClaimed ? '✓ +1 Bonus Star Claimed' : 'I discussed this! Claim +1 Bonus Star'}
              </button>
            </div>
          )}
          <div className="reader-footer">
            <button className="secondary-btn" disabled={readerPage === 0} onClick={() => gotoReaderPage(readerPage - 1)}>←</button>
            {readerPage < activeLesson.content[store.language].length - 1 ?
            <button className="primary-btn" onClick={() => gotoReaderPage(readerPage + 1)}>{t.next} <ChevronRight size={18}/></button> :
              <button className="primary-btn" onClick={() => setQuizOpen(true)}>{t.selfCheck}</button>}
          </div>
          {quizOpen && <ReaderQuiz lesson={activeLesson} lang={store.language} isOffline={store.isOffline} speak={speak} complete={finishQuiz} backToLearn={() => { setActiveLesson(null); setTab('learn'); }} />}
        </Modal>
      )}

      {qrLesson && <QrModal lesson={qrLesson} lang={store.language} onClose={() => setQrLesson(null)} />}
      {uploadOpen && (
        <Modal title={t.upload} onClose={() => setUploadOpen(false)} closeLabel={store.language === 'kn' ? 'ಮುಚ್ಚಿ' : store.language === 'hi' ? 'बंद करें' : 'Close'}>
          {uploadStep < 4 && <div className="upload-steps"><span className={uploadStep >= 1 ? 'active' : ''}>1</span><i/><span className={uploadStep >= 2 ? 'active' : ''}>2</span><i/><span className={uploadStep >= 3 ? 'active' : ''}>3</span></div>}
          {uploadStep === 1 && <div className="form-grid">
            <div className="wide ai-callout-card">
              <div className="ai-status-row">
                <strong>✨ {aiT.draftWithAi}</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <label className="secondary-btn ai-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', minHeight: 44, padding: '6px 12px' }}>
                    <Camera size={15}/> {scanLoading ? '...' : (store.language === 'kn' ? 'ಪುಸ್ತಕ / ಬೋರ್ಡ್ ಫೋಟೋ ಸ್ಕ್ಯಾನ್' : store.language === 'hi' ? 'पुस्तक / बोर्ड फ़ोटो स्कैन' : 'Scan Textbook / Chalkboard Photo')}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) void handleScanPhoto(file);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                  <button type="button" className="secondary-btn" onClick={() => setTeacherAiOpen(o => !o)}>{teacherAiOpen ? 'Hide' : 'Open'}</button>
                </div>
              </div>
              {teacherAiOpen && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    style={{ flex: '1 1 220px' }}
                    value={teacherAiTopic}
                    onChange={e => setTeacherAiTopic(e.target.value)}
                    placeholder={aiT.topicPlaceholder}
                  />
                  <button type="button" className="primary-btn" onClick={runTeacherAiDraft} disabled={teacherAiLoading}>
                    <Sparkles size={15}/> {teacherAiLoading ? '...' : aiT.generateDraft}
                  </button>
                </div>
              )}
            </div>
            <label>{t.titleLabel}<input value={uploadData.title} onChange={e => setUploadData(p => ({ ...p, title: e.target.value }))}/></label>
            <label>{t.chooseGrade}<select value={uploadData.grade} onChange={e => setUploadData(p => ({ ...p, grade: Number(e.target.value) }))}>{grades.map(g => <option key={g} value={g}>{gradeLabel(store.language, g)}</option>)}</select></label>
            <label>{t.chooseSubject}<select value={uploadData.subject} onChange={e => setUploadData(p => ({ ...p, subject: e.target.value as Subject }))}>{subjects.map(s => <option key={s} value={s}>{subjectLabel(store.language, s)}</option>)}</select></label>
            <label>{t.languageLabel}<select value={uploadData.language} onChange={e => setUploadData(p => ({ ...p, language: e.target.value as Lang | 'bilingual' }))}><option value="en">English</option><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option><option value="bilingual">{store.language === 'kn' ? 'ದ್ವಿಭಾಷೆ' : store.language === 'hi' ? 'द्विभाषी' : 'Bilingual'}</option></select></label>
            <label>{t.activityType}<select value={uploadData.type} onChange={e => setUploadData(p => ({ ...p, type: e.target.value as ActivityType }))}><option value="Story">{t.story}</option><option value="Match">{t.match}</option><option value="Math Lab">{t.math}</option></select></label>
          </div>}
          {uploadStep === 2 && <div className="form-grid">
            <div className="wide ai-toolbar-row">
              <button type="button" className="secondary-btn ai-btn" onClick={runTeacherAiDraft} disabled={teacherAiLoading}><Sparkles size={15}/> {teacherAiLoading ? '...' : aiT.draftWithAi}</button>
              <button type="button" className="secondary-btn" onClick={() => runTeacherAiTranslate('en')} disabled={teacherAiLoading}>{aiT.translateTo} EN</button>
              <button type="button" className="secondary-btn" onClick={() => runTeacherAiTranslate('kn')} disabled={teacherAiLoading}>{aiT.translateTo} ಕನ್ನಡ</button>
              <button type="button" className="secondary-btn" onClick={() => runTeacherAiTranslate('hi')} disabled={teacherAiLoading}>{aiT.translateTo} हिन्दी</button>
            </div>
            <label className="wide">{t.promptLabel}<input value={uploadData.prompt} onChange={e => setUploadData(p => ({ ...p, prompt: e.target.value }))}/></label>
            <label className="wide">{t.contentLabel}<textarea rows={7} maxLength={5000} value={uploadData.content} onChange={e => setUploadData(p => ({ ...p, content: e.target.value }))}/></label>
            <label>{t.answerLabel}<input value={uploadData.correctAnswer} onChange={e => setUploadData(p => ({ ...p, correctAnswer: e.target.value }))}/></label>
            <div className="sample-file"><button className="secondary-btn" onClick={() => setAttachmentFile(new File(['VidyaSetu sample worksheet'], 'sample-worksheet.txt', { type: 'text/plain' }))}>{t.sampleFile}</button></div>
            <label className="wide">{t.attachmentLabel}<input type="file" accept=".pdf,.png,.jpg,.svg,.txt" onChange={e => {
              const file = e.target.files?.[0];
              if (!file) { setAttachmentFile(null); return; }
              if (!/\.(pdf|png|jpe?g|svg|txt)$/i.test(file.name)) { setAttachmentFile(null); e.currentTarget.value = ''; setToast(t.chooseFileError); return; }
              if (file.size >= 5 * 1024 * 1024) { setAttachmentFile(null); e.currentTarget.value = ''; setToast(t.fileTooLarge); return; }
              setAttachmentFile(file);
            }}/>{attachmentFile && <small className="muted">{attachmentFile.name} • {Math.ceil(attachmentFile.size / 1024)} KB {attachmentFile.size < 500 * 1024 ? '• 2G/3G Safe' : ''} • saved offline with lesson</small>}</label>
          </div>}
          {uploadStep === 3 && <div className="upload-preview"><div className="preview-visual"><SubjectIcon subject={uploadData.subject}/></div><h3>{uploadData.title || t.titleLabel}</h3><p>{gradeLabel(store.language, uploadData.grade)} • {subjectLabel(store.language, uploadData.subject)} • {uploadData.language === 'en' ? 'English' : uploadData.language === 'kn' ? 'ಕನ್ನಡ' : uploadData.language === 'hi' ? 'हिन्दी' : 'Bilingual'}</p><small>{attachmentFile ? `${attachmentFile.name} • ${Math.ceil(attachmentFile.size / 1024)} KB` : t.noAttachment}</small></div>}
          {uploadStep === 4 && <div className="upload-preview"><div className="preview-visual"><ShieldCheck size={34}/></div><h3>{uploadData.title}</h3><p>{store.role === 'education_officer' && !store.isOffline ? t.publishedDistrict : store.isOffline ? t.queuedUpload : t.submittedUpload}</p><button className="secondary-btn" onClick={startAnotherUpload}>{t.startAnother}</button></div>}
          <div className="modal-actions">
            {uploadStep > 1 && uploadStep < 4 && <button className="secondary-btn" onClick={() => setUploadStep(s => s - 1)}>{t.backButton}</button>}
            {uploadStep === 1 || uploadStep === 2 ? <button className="primary-btn" onClick={advanceUpload}>{t.continueButton}</button> : uploadStep === 3 ? <button className="primary-btn" onClick={submitUpload}>{t.submitUpload}</button> : <button className="primary-btn" onClick={() => setUploadOpen(false)}>{t.done}</button>}
          </div>
        </Modal>
      )}
      {aiSetupOpen && (
        <Modal title={`✨ Gemini ${aiT.aiSetup}`} onClose={() => setAiSetupOpen(false)} closeLabel="Close">
          <div className="form-grid">
            <p className="wide muted">
              Backend <code>/api/ai</code>:{' '}
              <strong>
                {store.isOffline
                  ? 'Offline Mode (cached AI answers still load offline)'
                  : serverAiConfigured
                    ? 'Configured via server GEMINI_API_KEY'
                    : aiConfigured
                      ? 'Active via temporary session demo key'
                      : 'Not configured (set GEMINI_API_KEY on server for production)'}
              </strong>
            </p>
            <label className="wide">
              Temporary Demo Gemini API Key (stored in sessionStorage for dev/demo testing only)
              <input
                type="password"
                value={demoKeyDraft}
                onChange={e => setDemoKeyDraft(e.target.value)}
                placeholder="AIza..."
              />
            </label>
          </div>
          <div className="modal-actions">
            <button className="secondary-btn" onClick={() => { setDemoKeyDraft(''); setDemoSessionKey(''); setAiConfigured(serverAiConfigured); setToast('Demo key cleared'); }}>Clear Key</button>
            <button className="primary-btn" onClick={() => {
              setDemoSessionKey(demoKeyDraft);
              setAiConfigured(Boolean(demoKeyDraft.trim()) || serverAiConfigured);
              setAiSetupOpen(false);
              setToast(demoKeyDraft.trim() ? 'Demo Gemini key saved for this session' : 'Demo key cleared');
            }}>Save</button>
          </div>
        </Modal>
      )}
      {toast && <div className="toast">{toast}</div>}
      <footer className="app-footer"><span>{t.footer}</span><button onClick={resetDemo}>{t.resetDemo}</button></footer>
    </div>
  );
}
