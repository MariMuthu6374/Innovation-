/**
 * TypeScript definitions for the Task module (Kanban Board, Task Form, Task Preview/Details).
 */

export type TaskStatusName =
  | 'Backlog'
  | 'Selected for Development'
  | 'Dev'
  | 'QA'
  | 'Done'
  | string;

export interface TaskItem {
  taskId?: string;
  taskNo: string;
  prefix?: string;
  suffix?: string;
  title: string;
  assignedTo: string;
  taskStatusId?: string;
  taskStatus?: string;
  estimation?: string;
  haveAttachment?: boolean;
  haveImpactScreen?: boolean;
  haveTC?: boolean;
  haveChild?: boolean;
}

export interface TaskDescriptionEntry {
  taskDesc: string;
  estimation?: string | number;
}

export interface TaskFormData {
  title: string;
  description: string | TaskDescriptionEntry[];
  project: string;
  taskType: string;
  assignedTo: string;
  taskStatus: string;
  reporter?: string;
  causedBy?: string;
  estimation?: string | number;
  prefix?: string;
  taskNo?: string;
  suffix?: string;
}

export interface TaskDetailData {
  taskNo: string;
  title: string;
  status: string;
  createdBy?: string;
  createdDate?: string;
  modifiedBy?: string;
  modifiedDate?: string;
  projectName?: string;
  assignedTo?: string;
  reporter?: string;
  causedBy?: string;
  totalEstimation?: string;
  taskType?: string;
  descriptions: string[];
}

export interface TaskCommentItem {
  author: string;
  date: string;
  content: string;
}

export interface WorkLogInput {
  workingDate: string; // DD-MM-YYYY
  startTimeHour?: number | string;
  startTimeMinute?: number | string;
  startTimeMeridiem?: 'AM' | 'PM';
  endTimeHour?: number | string;
  endTimeMinute?: number | string;
  endTimeMeridiem?: 'AM' | 'PM';
}

export interface WorkLogItem {
  workedUser: string;
  date: string;
  totalHours: string;
}

export interface TaskSettingData {
  prefix?: string;
  initialNo: string | number;
  suffix?: string;
  editableTaskNo?: boolean;
}

export interface TaskFilterOptions {
  user?: string;
  project?: string;
  taskType?: string;
  taskNo?: string;
}
