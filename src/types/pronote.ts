export interface PeriodItem {
  id: string;
  name: string;
  kind: number;
  startDate: string;
  endDate: string;
}

export interface HolidayItem {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface TabSummary {
  location: number;
  periods: PeriodItem[];
  defaultPeriod?: PeriodItem;
}

export interface UserResourceSummary {
  index?: number;
  id: string;
  kind: number;
  name: string;
  className?: string;
  establishmentName: string;
  isDelegate?: boolean;
  isMemberCA?: boolean;
}

export interface SessionState {
  sessionToken: string | null;
  offlineMode: boolean;
  currentWeek: number;
  instance: {
    firstMonday: string;
    firstDate: string;
    lastDate: string;
    nextBusinessDay: string;
    version: number[];
    periods: PeriodItem[];
    holidays: HolidayItem[];
    weekFrequencies: Record<string, { label: string; fortnight: number }>;
    blocksPerDay: number;
  };
  user: {
    id: string;
    kind: number;
    name: string;
    resources: UserResourceSummary[];
    authorizations?: {
      canReadDiscussions: boolean;
      canDiscuss: boolean;
      tabs: number[];
    };
  };
  activeResource: {
    id: string;
    name: string;
    className?: string;
    establishmentName: string;
    tabs: Record<string, TabSummary>;
  };
}

export interface SubjectInfo {
  id: string;
  name: string;
  inGroups?: boolean;
}

export interface TimetableClassItem {
  is: 'lesson' | 'activity' | 'detention';
  id: string;
  backgroundColor?: string;
  startDate: string;
  endDate: string;
  blockLength: number;
  blockPosition: number;
  notes?: string;
  weekNumber: number;
  status?: string;
  canceled?: boolean;
  exempted?: boolean;
  test?: boolean;
  virtualClassrooms?: string[];
  personalNames?: string[];
  teacherNames?: string[];
  classrooms?: string[];
  groupNames?: string[];
  subject?: SubjectInfo;
  lessonResourceID?: string;
  title?: string;
  attendants?: string[];
  resourceTypeName?: string;
  resourceValue?: string;
}

export interface TimetableBundle {
  weekNumber: number;
  frequency: { label: string; fortnight: number } | null;
  classes: TimetableClassItem[];
  withCanceledClasses: boolean;
}

export interface AttachmentItem {
  kind: number;
  name: string;
  url: string;
  id: string;
}

export interface AssignmentItem {
  id: string;
  subject: SubjectInfo;
  description: string;
  backgroundColor: string;
  done: boolean;
  deadline: string;
  attachments: AttachmentItem[];
  difficulty: number;
  length?: number;
  themes: Array<{ id: string; name: string }>;
  resourceID?: string;
}

export interface ResourceContentItem {
  id: string;
  title?: string;
  description?: string;
  category: number;
  categoryText?: string;
  files: AttachmentItem[];
  themes: Array<{ id: string; name: string }>;
}

export interface ResourceItem {
  id: string;
  startDate: string;
  endDate: string;
  subject: SubjectInfo;
  haveAssignment: boolean;
  assignmentDeadline?: string;
  backgroundColor: string;
  contents: ResourceContentItem[];
  teachers: string[];
  groups: string[];
}

export interface GradeValue {
  kind: number;
  points: number;
}

export interface GradeItem {
  id: string;
  value: GradeValue;
  outOf: GradeValue;
  defaultOutOf?: GradeValue;
  date: string;
  subject: SubjectInfo;
  average?: GradeValue;
  max?: GradeValue;
  min?: GradeValue;
  coefficient: number;
  comment: string;
  commentaireSurNote?: string;
  isBonus: boolean;
  isOptional: boolean;
  isOutOf20: boolean;
}

export interface SubjectAverageItem {
  student?: GradeValue;
  class_average?: GradeValue;
  max?: GradeValue;
  min?: GradeValue;
  outOf?: GradeValue;
  defaultOutOf?: GradeValue;
  subject: SubjectInfo;
  backgroundColor: string;
}

export interface GradesOverview {
  subjectsAverages: SubjectAverageItem[];
  overallAverage?: GradeValue;
  classAverage?: GradeValue;
  grades: GradeItem[];
}

export interface GradesBundle {
  period: PeriodItem;
  periods: PeriodItem[];
  overview: GradesOverview;
}

export interface SkillItem {
  id: string;
  order: number;
  level: string;
  abbreviation: string;
  coefficient: number;
  domainName: string;
  itemName?: string;
  pillarName: string;
  pillarPrefixes: string[];
}

export interface EvaluationItem {
  name: string;
  id: string;
  teacher: string;
  coefficient: number;
  description: string;
  subject: SubjectInfo;
  levels: string[];
  skills: SkillItem[];
  date: string;
}

export interface NotebookAbsence {
  id: string;
  startDate: string;
  endDate: string;
  justified: boolean;
  opened: boolean;
  daysMissed: number;
  hoursMissed: number;
  minutesMissed: number;
  reason?: string;
}

export interface NotebookDelay {
  id: string;
  date: string;
  minutes: number;
  justified: boolean;
  justification?: string;
  reason?: string;
}

export interface NotebookPunishment {
  id: string;
  title: string;
  reasons: string[];
  exclusion: boolean;
  workToDo: string;
  circumstances: string;
  giver: string;
  dateGiven: string;
  durationMinutes: number;
}

export interface NotebookObservation {
  id: string;
  date: string;
  name: string;
  kind: number;
  subject?: SubjectInfo;
  reason?: string;
}

export interface NotebookData {
  absences: NotebookAbsence[];
  delays: NotebookDelay[];
  punishments: NotebookPunishment[];
  observations: NotebookObservation[];
}

export interface NotebookBundle {
  period: PeriodItem;
  periods: PeriodItem[];
  notebook: NotebookData;
}

export interface DiscussionSummary {
  index: number;
  creator?: string;
  recipientName?: string;
  date: string;
  subject: string;
  numberOfMessages: number;
  numberOfMessagesUnread: number;
  closed: boolean;
}

export interface DiscussionMessageItem {
  id: string;
  content: string;
  creationDate: string;
  author?: { name: string; kind: number };
  receiver?: { name: string; kind: number };
  files: AttachmentItem[];
}

export interface NewsItemView {
  id: string;
  is: 'information' | 'survey';
  title?: string;
  category: { id: string; name: string };
  creationDate: string;
  startDate: string;
  endDate: string;
  author: string;
  read: boolean;
  content?: string;
  attachments?: AttachmentItem[];
  needToAcknowledge?: boolean;
  acknowledged?: boolean;
}

export interface FoodItem {
  name: string;
  allergens: Array<{ name: string; color: string }>;
  labels: Array<{ name: string; color: string }>;
}

export interface MealData {
  name?: string;
  entry?: FoodItem[];
  main?: FoodItem[];
  side?: FoodItem[];
  drink?: FoodItem[];
  fromage?: FoodItem[];
  dessert?: FoodItem[];
}

export interface MenuDay {
  date: string;
  lunch?: MealData;
  dinner?: MealData;
}

export interface WeekMenuBundle {
  containsLunch: boolean;
  containsDinner: boolean;
  days: MenuDay[];
  weeks: number[];
}

export interface DashboardBundle {
  currentWeek: number;
  timetable: TimetableBundle | null;
  nextTimetable?: TimetableBundle | null;
  assignments: AssignmentItem[];
  grades: GradesOverview | null;
  notebook: NotebookData | null;
  news: { categories: Array<{ id: string; name: string }>; items: NewsItemView[] } | null;
  menus: WeekMenuBundle | null;
}

export interface AccountInfo {
  address: string[];
  postalCode: string;
  province: string;
  country: string;
  city: string;
  email: string;
  phone: string;
  INE: string;
}

export type AppSection =
  | 'accueil'
  | 'emploi-du-temps'
  | 'cahier-de-textes'
  | 'notes'
  | 'competences'
  | 'vie-scolaire'
  | 'messagerie'
  | 'informations'
  | 'cantine'
  | 'parametres';
