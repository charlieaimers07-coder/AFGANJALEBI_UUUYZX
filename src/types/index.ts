
export type CategoryId = string;

export interface TelegramMedia {
  provider: string;
  chat_id: string;
  message_id: number;
  batch_id: string;
}

export interface Lecture {
  id: string;
  title: string;
  duration: string | number;
  chapter: string;
  topic?: string;
  videoUrl?: string;
  youtubeId?: string;
  pdfUrl?: string;
  pdfName?: string;
  mimeType?: string;
  telegram?: TelegramMedia;
  completed?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;

  // Actual Telegram topic name.
  topic?: string;
  chapter?: string;

  pages: number;
  fileSize: string;
  badge?: string;
  downloadUrl?: string;
  previewContent?: string[];
  mimeType?: string;
  fileType?: string;
  fileName?: string;
  telegram?: TelegramMedia;
}

export interface CourseFolder {
  id: string;
  folderId?: string;
  streamingGatewayUrl?: string | null;
  code: string;
  title: string;
  faculty: string;
  category: CategoryId;
  categoryName: string;
  description: string;
  tag: string;
  badge?: string;
  accentColor?: string;
  imageUrl?: string;
  deliveryType?: 'Live' | 'Recorded';
  accessType?: 'Free' | 'Paid';

  totalLectures: number;
  totalNotes: number;

  rating: number;
  studentsEnrolled: string;

  telegramGroup?: string;

  chapters: {
    name: string;
    lectures: Lecture[];
  }[];

  notes: NoteItem[];
}
