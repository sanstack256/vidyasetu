import type { AppLanguage, AppSubject, Lesson } from '../store/VidyaSetuContext.tsx';

export type LibrarySource =
  | 'StoryWeaver'
  | 'NCERT'
  | 'KTBS'
  | 'OpenLibrary'
  | 'Gutendex'
  | 'VidyaSetu';

export type LibraryCategory = 'Textbooks' | 'Storybooks' | 'Offline-Ready' | 'Web Books';

export interface LibraryBook {
  id: string;
  title: string;
  titleLocalized?: Record<AppLanguage, string>;
  author: string;
  source: LibrarySource;
  accessType: 'offline' | 'web';
  grade: number | null;
  subject: AppSubject | 'Storybooks';
  language: AppLanguage | 'bilingual' | string;
  category: LibraryCategory;
  readUrl: string;
  coverUrl?: string | null;
  description: string;
  descriptionLocalized?: Record<AppLanguage, string>;
  sizeKb?: number;
  lessonId?: number;
}

export interface SavedLibraryBookmark {
  book: LibraryBook;
  note: string;
  savedAt: string;
}

export const CURATED_PORTAL_BOOKS: LibraryBook[] = [
  // Pratham Books – StoryWeaver (CC-BY Open Children's Storybooks)
  {
    id: 'portal-sw-kn',
    title: 'Kannada Primary Storybooks',
    titleLocalized: {
      en: 'Kannada Primary Storybooks',
      kn: 'ಕನ್ನಡ ಪ್ರಾಥಮಿಕ ಕಥೆ ಪುಸ್ತಕಗಳು',
      hi: 'कन्नड़ प्राथमिक कहानी पुस्तकें',
    },
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    accessType: 'web',
    grade: 1,
    subject: 'Kannada',
    language: 'kn',
    category: 'Storybooks',
    readUrl: 'https://storyweaver.org.in/en/stories?language=Kannada&sort=Ratings',
    description: 'Free CC-BY illustrated Kannada picture stories for early primary readers.',
    descriptionLocalized: {
      en: 'Free CC-BY illustrated Kannada picture stories for early primary readers.',
      kn: 'ಪ್ರಾಥಮಿಕ ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ಉಚಿತ ಚಿತ್ರಸಹಿತ ಕನ್ನಡ ಕಥೆ ಪುಸ್ತಕಗಳು.',
      hi: 'प्राथमिक बच्चों के लिए मुफ्त सचित्र कन्नड़ कहानी पुस्तकें।',
    },
  },
  {
    id: 'portal-sw-hi',
    title: 'Hindi Primary Storybooks',
    titleLocalized: {
      en: 'Hindi Primary Storybooks',
      kn: 'ಹಿಂದಿ ಪ್ರಾಥಮಿಕ ಕಥೆ ಪುಸ್ತಕಗಳು',
      hi: 'हिन्दी प्राथमिक कहानी पुस्तकें',
    },
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    accessType: 'web',
    grade: 2,
    subject: 'Hindi',
    language: 'hi',
    category: 'Storybooks',
    readUrl: 'https://storyweaver.org.in/en/stories?language=Hindi&sort=Ratings',
    description: 'Top-rated open-licensed Hindi children’s storybooks for Classes 1–3.',
    descriptionLocalized: {
      en: 'Top-rated open-licensed Hindi children’s storybooks for Classes 1–3.',
      kn: 'ತರಗತಿ 1–3 ಮಕ್ಕಳಿಗಾಗಿ ಉತ್ತಮ ಹಿಂದಿ ಕಥೆ ಪುಸ್ತಕಗಳು.',
      hi: 'कक्षा 1–3 के लिए लोकप्रिय मुफ्त हिन्दी कहानी पुस्तकें।',
    },
  },
  {
    id: 'portal-sw-en-l1',
    title: 'English Level 1 Picture Stories',
    titleLocalized: {
      en: 'English Level 1 Picture Stories',
      kn: 'ಇಂಗ್ಲಿಷ್ ಹಂತ 1 ಚಿತ್ರ ಕಥೆಗಳು',
      hi: 'अंग्रेज़ी स्तर 1 चित्र कहानियाँ',
    },
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    accessType: 'web',
    grade: 1,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://storyweaver.org.in/en/stories?language=English&level=1',
    description: 'Big-print, simple English Level 1 storybooks for beginning readers.',
    descriptionLocalized: {
      en: 'Big-print, simple English Level 1 storybooks for beginning readers.',
      kn: 'ಹೊಸದಾಗಿ ಓದುವ ಮಕ್ಕಳಿಗಾಗಿ ಸರಳ ಇಂಗ್ಲಿಷ್ ಹಂತ 1 ಕಥೆಗಳು.',
      hi: 'शुरुआती पाठकों के लिए सरल अंग्रेज़ी स्तर 1 की कहानियाँ।',
    },
  },
  {
    id: 'portal-sw-en-l2',
    title: 'English Level 2 Growing Readers',
    titleLocalized: {
      en: 'English Level 2 Growing Readers',
      kn: 'ಇಂಗ್ಲಿಷ್ ಹಂತ 2 ಕಥೆಗಳು',
      hi: 'अंग्रेज़ी स्तर 2 की कहानियाँ',
    },
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    accessType: 'web',
    grade: 3,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://storyweaver.org.in/en/stories?language=English&level=2',
    description: 'Short sentences and everyday vocabulary for Class 2–3 English learners.',
    descriptionLocalized: {
      en: 'Short sentences and everyday vocabulary for Class 2–3 English learners.',
      kn: 'ತರಗತಿ 2–3 ವಿದ್ಯಾರ್ಥಿಗಳಿಗಾಗಿ ಸರಳ ಇಂಗ್ಲಿಷ್ ಕಥೆಗಳು.',
      hi: 'कक्षा 2–3 के बच्चों के लिए सरल शब्दों वाली अंग्रेज़ी कहानियाँ।',
    },
  },
  {
    id: 'portal-sw-stem',
    title: 'STEM & Nature Curiosity Stories',
    titleLocalized: {
      en: 'STEM & Nature Curiosity Stories',
      kn: 'ವಿಜ್ಞಾನ ಮತ್ತು ಪರಿಸರ ಕಥೆಗಳು',
      hi: 'विज्ञान और प्रकृति की कहानियाँ',
    },
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    accessType: 'web',
    grade: 4,
    subject: 'EVS',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://storyweaver.org.in/en/stories?category=STEM',
    description: 'Open-access science, math, and nature storybooks that spark curiosity.',
    descriptionLocalized: {
      en: 'Open-access science, math, and nature storybooks that spark curiosity.',
      kn: 'ವಿಜ್ಞಾನ, ಗಣಿತ ಮತ್ತು ಪ್ರಕೃತಿ ಕುತೂಹಲ ಮೂಡಿಸುವ ಕಥೆ ಪುಸ್ತಕಗಳು.',
      hi: 'विज्ञान, गणित और प्रकृति के प्रति जिज्ञासा जगाने वाली कहानियाँ।',
    },
  },

  // NCERT Official Textbooks (Verified Direct Chapter PDFs — Previewed Directly In-App)
  {
    id: 'portal-ncert-c1-math',
    title: 'NCERT Class 1 Mathematics (Joyful Maths · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 1 Mathematics (Joyful Maths · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 1 ಗಣಿತ ಪಠ್ಯಪುಸ್ತಕ (PDF)',
      hi: 'NCERT कक्षा 1 गणित (आनंदमय गणित · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 1,
    subject: 'Mathematics',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/aejm101.pdf',
    description: 'Official NCERT Class I Mathematics Chapter 1 PDF — previews directly inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Official NCERT Class I Mathematics Chapter 1 PDF — previews directly inside VidyaSetu.',
      kn: 'NCERT ತರಗತಿ 1 ಗಣಿತ ಅಧ್ಯಾಯ 1 PDF — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ನೇರವಾಗಿ ಓದಿ.',
      hi: 'NCERT कक्षा 1 गणित अध्याय 1 PDF — सीधे विद्यासेतु में पढ़ें।',
    },
  },
  {
    id: 'portal-ncert-c1-eng',
    title: 'NCERT Class 1 English (Mridang · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 1 English (Mridang · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 1 ಇಂಗ್ಲಿಷ್ (ಮೃದಂಗ · PDF)',
      hi: 'NCERT कक्षा 1 अंग्रेज़ी (मृदंग · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 1,
    subject: 'English',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/aemr101.pdf',
    description: 'Official NCERT Class I English Mridang Chapter 1 illustrated PDF.',
    descriptionLocalized: {
      en: 'Official NCERT Class I English Mridang Chapter 1 illustrated PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 1 ಇಂಗ್ಲಿಷ್ ಮೃದಂಗ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 1 अंग्रेज़ी मृदंग अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-ncert-c1-hi',
    title: 'NCERT Class 1 Hindi (Sarangi · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 1 Hindi (Sarangi · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 1 ಹಿಂದಿ (ಸಾರಂಗಿ · PDF)',
      hi: 'NCERT कक्षा 1 हिन्दी (सारंगी · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 1,
    subject: 'Hindi',
    language: 'hi',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/ahsr101.pdf',
    description: 'Official NCERT Class I Hindi Sarangi Chapter 1 PDF.',
    descriptionLocalized: {
      en: 'Official NCERT Class I Hindi Sarangi Chapter 1 PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 1 ಹಿಂದಿ ಸಾರಂಗಿ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 1 हिन्दी सारंगी अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-ncert-c2-math',
    title: 'NCERT Class 2 Mathematics (Joyful Maths · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 2 Mathematics (Joyful Maths · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 2 ಗಣಿತ (PDF)',
      hi: 'NCERT कक्षा 2 गणित (आनंदमय गणित · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 2,
    subject: 'Mathematics',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/bejm101.pdf',
    description: 'Official NCERT Class II Mathematics Chapter 1 illustrated PDF.',
    descriptionLocalized: {
      en: 'Official NCERT Class II Mathematics Chapter 1 illustrated PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 2 ಗಣಿತ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 2 गणित अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-ncert-c2-eng',
    title: 'NCERT Class 2 English (Mridang · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 2 English (Mridang · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 2 ಇಂಗ್ಲಿಷ್ (ಮೃದಂಗ · PDF)',
      hi: 'NCERT कक्षा 2 अंग्रेज़ी (मृदंग · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 2,
    subject: 'English',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/bemr101.pdf',
    description: 'Official NCERT Class II English textbook with poems, dialogues, and stories (PDF).',
    descriptionLocalized: {
      en: 'Official NCERT Class II English textbook with poems, dialogues, and stories (PDF).',
      kn: 'ಪದ್ಯಗಳು ಮತ್ತು ಕಥೆಗಳಿರುವ ಅಧಿಕೃತ NCERT ತರಗತಿ 2 ಇಂಗ್ಲಿಷ್ PDF.',
      hi: 'कविताओं और कहानियों के साथ आधिकारिक NCERT कक्षा 2 अंग्रेज़ी PDF।',
    },
  },
  {
    id: 'portal-ncert-c3-eng',
    title: 'NCERT Class 3 English (Santoor · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 3 English (Santoor · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 3 ಇಂಗ್ಲಿಷ್ (ಸಂತೂರ್ · PDF)',
      hi: 'NCERT कक्षा 3 अंग्रेज़ी (संतूर · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 3,
    subject: 'English',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/cesa101.pdf',
    description: 'Official NCERT Class III English Santoor Chapter 1 illustrated PDF.',
    descriptionLocalized: {
      en: 'Official NCERT Class III English Santoor Chapter 1 illustrated PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 3 ಇಂಗ್ಲಿಷ್ ಸಂತೂರ್ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 3 अंग्रेज़ी संतूर अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-ncert-c3-hi',
    title: 'NCERT Class 3 Hindi (Veena · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 3 Hindi (Veena · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 3 ಹಿಂದಿ (ವೀಣಾ · PDF)',
      hi: 'NCERT कक्षा 3 हिन्दी (वीणा · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 3,
    subject: 'Hindi',
    language: 'hi',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/chve101.pdf',
    description: 'Official NCERT Class III Hindi reader Chapter 1 PDF — previews directly in-app.',
    descriptionLocalized: {
      en: 'Official NCERT Class III Hindi reader Chapter 1 PDF — previews directly in-app.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 3 ಹಿಂದಿ ವೀಣಾ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 3 हिन्दी वीणा अध्याय 1 PDF — यहीं पढ़ें।',
    },
  },
  {
    id: 'portal-ncert-c4-evs',
    title: 'NCERT Class 4 EVS (Looking Around · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 4 EVS (Looking Around · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 4 ಪರಿಸರ ಅಧ್ಯಯನ (PDF)',
      hi: 'NCERT कक्षा 4 पर्यावरण अध्ययन (आस-पास · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 4,
    subject: 'EVS',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/deap101.pdf',
    description: 'Official Class IV Environmental Studies Chapter 1 PDF.',
    descriptionLocalized: {
      en: 'Official Class IV Environmental Studies Chapter 1 PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 4 ಪರಿಸರ ಅಧ್ಯಯನ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 4 पर्यावरण अध्ययन अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-ncert-c5-math',
    title: 'NCERT Class 5 Mathematics (Math-Magic · Ch. 1 PDF)',
    titleLocalized: {
      en: 'NCERT Class 5 Mathematics (Math-Magic · Ch. 1 PDF)',
      kn: 'NCERT ತರಗತಿ 5 ಗಣಿತ ಪಠ್ಯಪುಸ್ತಕ (PDF)',
      hi: 'NCERT कक्षा 5 गणित (गणित का जादू · PDF)',
    },
    author: 'NCERT Official PDF',
    source: 'NCERT',
    accessType: 'web',
    grade: 5,
    subject: 'Mathematics',
    language: 'en',
    category: 'Textbooks',
    readUrl: 'https://ncert.nic.in/textbook/pdf/eemh101.pdf',
    description: 'Official Class V NCERT Mathematics Chapter 1 PDF.',
    descriptionLocalized: {
      en: 'Official Class V NCERT Mathematics Chapter 1 PDF.',
      kn: 'ಅಧಿಕೃತ NCERT ತರಗತಿ 5 ಗಣಿತ ಅಧ್ಯಾಯ 1 PDF.',
      hi: 'आधिकारिक NCERT कक्षा 5 गणित अध्याय 1 PDF।',
    },
  },
  {
    id: 'portal-gutenberg-aesop',
    title: "Aesop's Fables (Full Illustrated E-Book)",
    titleLocalized: {
      en: "Aesop's Fables (Full E-Book)",
      kn: 'ಈಸೋಪನ ನೀತಿಕಥೆಗಳು (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'ईसप की नीतिकथाएँ (पूर्ण ई-बुक)',
    },
    author: 'Aesop · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 3,
    subject: 'Storybooks',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/cache/epub/21/pg21.txt',
    description: 'Classic moral fables for children — fetched live and paginated right inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Classic moral fables for children — fetched live and paginated right inside VidyaSetu.',
      kn: 'ಮಕ್ಕಳಿಗಾಗಿ ಪ್ರಸಿದ್ಧ ನೀತಿಕಥೆಗಳು — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ಪೂರ್ಣವಾಗಿ ಓದಿ.',
      hi: 'बच्चों के लिए प्रसिद्ध नीतिकथाएँ — सीधे विद्यासेतु में पृष्ठ-दर-पृष्ठ पढ़ें।',
    },
  },
  {
    id: 'portal-gutenberg-alice',
    title: "Alice's Adventures in Wonderland (Full E-Book)",
    titleLocalized: {
      en: "Alice's Adventures in Wonderland (Full E-Book)",
      kn: 'ಆಲಿಸ್ ಇನ್ ವಂಡರ್‌ಲ್ಯಾಂಡ್ (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'एलिस इन वंडरलैंड (पूर्ण ई-बुक)',
    },
    author: 'Lewis Carroll · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 5,
    subject: 'Storybooks',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/cache/epub/11/pg11.txt',
    description: 'Complete public-domain storybook paginated for comfortable in-app reading.',
    descriptionLocalized: {
      en: 'Complete public-domain storybook paginated for comfortable in-app reading.',
      kn: 'ಸಂಪೂರ್ಣ ಕಥೆ ಪುಸ್ತಕ — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ನೇರವಾಗಿ ಓದಿ.',
      hi: 'संपूर्ण कहानी पुस्तक — विद्यासेतु के भीतर आराम से पढ़ें।',
    },
  },

  // Additional Full Multi-Page Children's Storybooks (Project Gutenberg — Paginated In-App)
  {
    id: 'portal-gutenberg-oz',
    title: 'The Wonderful Wizard of Oz (Full E-Book)',
    titleLocalized: {
      en: 'The Wonderful Wizard of Oz (Full E-Book)',
      kn: 'ದಿ ವಂಡರ್‌ಫುಲ್ ವಿಜಾರ್ಡ್ ಆಫ್ ಓಜ್ (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'द वंडरफुल विज़ार्ड ऑफ़ ओज़ (पूर्ण ई-बुक)',
    },
    author: 'L. Frank Baum · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 4,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/ebooks/55.txt.utf-8',
    description: 'Complete adventure storybook — fetched live and paginated right inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Complete adventure storybook — fetched live and paginated right inside VidyaSetu.',
      kn: 'ಸಂಪೂರ್ಣ ಸಾಹಸ ಕಥೆ ಪುಸ್ತಕ — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ನೇರವಾಗಿ ಓದಿ.',
      hi: 'संपूर्ण साहसिक कहानी पुस्तक — सीधे विद्यासेतु में पढ़ें।',
    },
  },
  {
    id: 'portal-gutenberg-grimm',
    title: "Grimms' Fairy Tales (Full E-Book)",
    titleLocalized: {
      en: "Grimms' Fairy Tales (Full E-Book)",
      kn: 'ಗ್ರಿಮ್ಸ್ ಕಾಲ್ಪನಿಕ ಕಥೆಗಳು (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'ग्रिम्स की परी कथाएँ (पूर्ण ई-बुक)',
    },
    author: 'Brothers Grimm · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 3,
    subject: 'Storybooks',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/ebooks/2591.txt.utf-8',
    description: 'Classic fairy tales paginated for smooth reading inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Classic fairy tales paginated for smooth reading inside VidyaSetu.',
      kn: 'ಪ್ರಸಿದ್ಧ ಕಾಲ್ಪನಿಕ ಕಥೆಗಳು — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ಓದಿ.',
      hi: 'प्रसिद्ध परी कथाएँ — विद्यासेतु में पृष्ठ-दर-पृष्ठ पढ़ें।',
    },
  },
  {
    id: 'portal-gutenberg-jungle',
    title: 'The Jungle Book (Full E-Book)',
    titleLocalized: {
      en: 'The Jungle Book (Full E-Book)',
      kn: 'ದಿ ಜಂಗಲ್ ಬುಕ್ (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'द जंगल बुक (पूर्ण ई-बुक)',
    },
    author: 'Rudyard Kipling · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 4,
    subject: 'Storybooks',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/ebooks/236.txt.utf-8',
    description: 'Mowgli’s forest adventures set in India — read full chapters inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Mowgli’s forest adventures set in India — read full chapters inside VidyaSetu.',
      kn: 'ಮೋಗ್ಲಿಯ ಕಾಡಿನ ಕಥೆಗಳು — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ಪೂರ್ಣವಾಗಿ ಓದಿ.',
      hi: 'मोगली के जंगल के रोमांच — सीधे विद्यासेतु में पढ़ें।',
    },
  },
  {
    id: 'portal-gutenberg-peterpan',
    title: 'Peter Pan (Full E-Book)',
    titleLocalized: {
      en: 'Peter Pan (Full E-Book)',
      kn: 'ಪೀಟರ್ ಪ್ಯಾನ್ (ಪೂರ್ಣ ಪುಸ್ತಕ)',
      hi: 'पीटर पैन (पूर्ण ई-बुक)',
    },
    author: 'J. M. Barrie · Project Gutenberg',
    source: 'Gutendex',
    accessType: 'web',
    grade: 5,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    readUrl: 'https://www.gutenberg.org/ebooks/16.txt.utf-8',
    description: 'Classic children’s story — fetched live and paginated inside VidyaSetu.',
    descriptionLocalized: {
      en: 'Classic children’s story — fetched live and paginated inside VidyaSetu.',
      kn: 'ಮಕ್ಕಳ ಪ್ರಸಿದ್ಧ ಕಥೆ — ವಿದ್ಯಾಸೇತುವಿನಲ್ಲಿಯೇ ಓದಿ.',
      hi: 'बच्चों की प्रसिद्ध कहानी — सीधे विद्यासेतु में पढ़ें।',
    },
  },
];

export function lessonToLibraryBook(lesson: Lesson): LibraryBook {
  return {
    id: `local-lesson-${lesson.id}`,
    title: lesson.title.en,
    titleLocalized: lesson.title,
    author: lesson.teacherCreated ? 'School Teacher' : 'VidyaSetu Curriculum',
    source: 'VidyaSetu',
    accessType: 'offline',
    grade: lesson.grade,
    subject: lesson.subject,
    language: lesson.language,
    category: 'Offline-Ready',
    readUrl: lesson.slug ? `/l/${lesson.slug}` : `/?lesson=${lesson.id}`,
    description: lesson.description.en,
    descriptionLocalized: lesson.description,
    sizeKb: lesson.sizeKb,
    lessonId: lesson.id,
  };
}

export function getBookDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'vidyasetu.local';
  }
}
