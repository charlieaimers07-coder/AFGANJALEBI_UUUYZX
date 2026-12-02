export type CategoryId = string;

export interface Lecture {
  id: string;
  title: string;
  duration: string;
  chapter: string;
  videoUrl?: string;
  youtubeId?: string;
  pdfUrl?: string;
  pdfName?: string;
  completed?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  pages: number;
  fileSize: string;
  badge?: string;
  downloadUrl?: string;
  previewContent?: string[];
}

export interface CourseFolder {
  id: string;
  folderId?: string;
  code: string; // e.g. "GK-01", "MA-02"
  title: string;
  faculty: string;
  category: CategoryId;
  categoryName: string;
  description: string;
  tag: string;
  badge?: string;
  accentColor?: string; // emerald, amber, cyan, purple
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
