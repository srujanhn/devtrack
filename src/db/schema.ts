import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { PRIORITIES, ROLES, STATUSES } from "../lib/constants";

export const roleEnum = pgEnum("role", ROLES);
export const statusEnum = pgEnum("task_status", STATUSES);
export const priorityEnum = pgEnum("task_priority", PRIORITIES);

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    /** Always stored in lower case. */
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    /** Null for people who only sign in through Google or GitHub. */
    passwordHash: text("password_hash"),
    /** Bumped to sign the user out of every device. */
    tokenVersion: integer("token_version").notNull().default(0),
    /** Set only for people made by the demo button. They are deleted after this time. */
    demoExpiresAt: timestamp("demo_expires_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_key").on(t.email)],
);

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.providerAccountId] }),
    index("oauth_accounts_user_idx").on(t.userId),
  ],
);

export const teams = pgTable("teams", {
  id: id(),
  name: text("name").notNull(),
  /** Set only for teams made by the demo button. They are deleted after this time. */
  demoExpiresAt: timestamp("demo_expires_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.teamId, t.userId] }),
    index("memberships_user_idx").on(t.userId),
  ],
);

export const invites = pgTable(
  "invites",
  {
    id: id(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    /** When set, only an account with this email can accept. */
    email: text("email"),
    role: roleEnum("role").notNull(),
    /** SHA-256 of the token in the link. The token itself is never stored. */
    tokenHash: text("token_hash").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("invites_token_hash_key").on(t.tokenHash),
    index("invites_team_idx").on(t.teamId),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: id(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Short prefix for task ids, for example WEB in WEB-12. */
    key: text("key").notNull(),
    description: text("description").notNull().default(""),
    archived: boolean("archived").notNull().default(false),
    lastTaskNumber: integer("last_task_number").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("projects_team_key_key").on(t.teamId, t.key)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    status: statusEnum("status").notNull().default("todo"),
    priority: priorityEnum("priority").notNull().default("medium"),
    labels: text("labels").array().notNull().default(sql`'{}'::text[]`),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    dueDate: date("due_date", { mode: "string" }),
    estimateMinutes: integer("estimate_minutes"),
    /** Order inside the board column. */
    position: integer("position").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("tasks_project_number_key").on(t.projectId, t.number),
    index("tasks_board_idx").on(t.projectId, t.status, t.position),
    index("tasks_assignee_idx").on(t.assigneeId),
  ],
);

export const comments = pgTable(
  "comments",
  {
    id: id(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_task_idx").on(t.taskId, t.createdAt)],
);

/** One row per person, task and day. */
export const timeEntries = pgTable(
  "time_entries",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    minutes: integer("minutes").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.taskId, t.date] }),
    index("time_entries_task_date_idx").on(t.taskId, t.date),
    check("time_entries_minutes_range", sql`${t.minutes} > 0 and ${t.minutes} <= 1440`),
  ],
);

export type ActivityData = {
  taskRef?: string;
  taskTitle?: string;
  projectName?: string;
  from?: string;
  to?: string;
  person?: string;
};

export const activity = pgTable(
  "activity",
  {
    id: id(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    /** Kept as null after the task is deleted, so the history still reads. */
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    data: jsonb("data").$type<ActivityData>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_team_idx").on(t.teamId, t.createdAt),
    index("activity_task_idx").on(t.taskId, t.createdAt),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    link: text("link").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);
