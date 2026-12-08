export type NotebookLayout = 'cornell' | 'lined' | 'dotgrid' | 'graph' | 'blank';
export type InkStyle = 'fountain-blue' | 'graphite' | 'sepia' | 'forest';
export type PaperTone = 'ivory' | 'cream' | 'legal-yellow' | 'blueprint';
export type HandwritingFont =
  | 'caveat'
  | 'kalam'
  | 'patrick-hand'
  | 'indie-flower'
  | 'shadows-into-light'
  | 'architects-daughter';
export type FolderColor = 'slate' | 'indigo' | 'emerald' | 'amber' | 'rose';

export interface NoteSection {
  id: string;
  heading: string;
  cue: string;
  bullets: string[];
  highlight?: string;
  diagramNote?: string;
}

export interface ConceptCard {
  id: string;
  term: string;
  technicalDefinition: string;
  plainExplanation: string;
  everydayAnalogy: string;
}

export interface MarginAnnotation {
  id: string;
  sectionId: string;
  text: string;
  kind: 'margin' | 'ai-pin' | 'question';
  createdAtIso: string;
}

export interface FolderItem {
  id: string;
  ownerId: string;
  name: string;
  parentId: string; // 'root' or parent folder id
  color: FolderColor;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotebookDoc {
  id: string;
  ownerId: string;
  folderId: string; // 'root' or folder id
  title: string;
  sourceFileName: string;
  pageCount: number;
  layout: NotebookLayout;
  inkStyle: InkStyle;
  paperTone: PaperTone;
  fontStyle: HandwritingFont;
  summary: string;
  plainEnglishSummary: string;
  keyTakeaways: string[];
  sections: NoteSection[];
  concepts: ConceptCard[];
  annotations: MarginAnnotation[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AiExplainResponse {
  heading: string;
  plainExplanation: string;
  analogy: string;
  stepByStep: string[];
  marginNote: string;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  defaultLayout: NotebookLayout;
  createdAt?: unknown;
  updatedAt?: unknown;
}
