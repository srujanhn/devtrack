"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useDndContext,
  useDroppable,
  useSensor,
  useSensors,
  type ClientRect,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MessageSquare, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { cx } from "@/lib/cx";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/constants";
import { api, useProjectTasks, type TaskRow } from "./client";
import { NewTask } from "./new-task";
import { DueDate, PriorityIcon, StatusIcon, TaskRef } from "./task-bits";
import { Avatar, Label } from "./ui";
import { useTaskLink } from "./use-task-link";
import { useWorkspace } from "./workspace";

type Columns = Record<Status, string[]>;

const toColumns = (tasks: TaskRow[]) =>
  Object.fromEntries(
    STATUSES.map((status) => [status, tasks.filter((task) => task.status === status).map((task) => task.id)]),
  ) as Columns;

/** The column under this x position, or the nearest one when it's in a gap. */
function columnAt(x: number, rects: Map<string | number, ClientRect>): Status | undefined {
  const distance = (status: Status) => {
    const rect = rects.get(status);
    return rect ? Math.max(rect.left - x, x - rect.right, 0) : Infinity;
  };
  return STATUSES.reduce((best, status) => (distance(status) < distance(best) ? status : best));
}

const middle = (rect: ClientRect) => rect.left + rect.width / 2;

/** Left and right go to the next column. Up and down move within one. */
const moveByKey: KeyboardCoordinateGetter = (event, args) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.code];
  if (!step) return sortableKeyboardCoordinates(event, args);
  event.preventDefault();
  const { collisionRect, droppableRects } = args.context;
  if (!collisionRect) return;
  const current = columnAt(middle(collisionRect), droppableRects);
  const target = current && droppableRects.get(STATUSES[STATUSES.indexOf(current) + step] ?? current);
  return target && { x: target.left + (target.width - collisionRect.width) / 2, y: target.top };
};

export function Board({ projectId, tasks, readOnly }: { projectId: string; tasks: TaskRow[]; readOnly: boolean }) {
  const { mutate } = useProjectTasks(projectId);
  const { fail } = useWorkspace();
  const { openTask } = useTaskLink();
  const [creatingIn, setCreatingIn] = useState<Status | null>(null);
  // While a card is in the air the board follows the pointer, not the server.
  const [drag, setDrag] = useState<{ id: string; columns: Columns } | null>(null);
  const dndId = useId();

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const columns = drag?.columns ?? toColumns(tasks);
  const columnOf = (source: Columns, id: string) =>
    STATUSES.find((status) => status === id) ?? STATUSES.find((status) => source[status].includes(id));

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: moveByKey,
      // Enter opens the card, so only Space picks it up.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  // First the column, then the nearest card in it. Comparing every card at once
  // would pick a neighbour's card over an empty column.
  const findTarget: CollisionDetection = (args) => {
    const x = args.pointerCoordinates?.x ?? middle(args.collisionRect);
    const column = columnAt(x, args.droppableRects);
    if (!column) return [];
    const inColumn = (id: string) => columns[column].includes(id);
    const cards = args.droppableContainers.filter(({ id }) => inColumn(String(id)));
    const list = args.droppableContainers.filter(({ id }) => id === column);
    return closestCenter({ ...args, droppableContainers: cards.length > 0 ? cards : list });
  };

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over || !drag) return;
    const id = String(active.id);
    const overId = String(over.id);
    const from = columnOf(drag.columns, id);
    const to = columnOf(drag.columns, overId);
    if (!from || !to || from === to) return;
    const target = drag.columns[to];
    const overIndex = target.indexOf(overId);
    const top = active.rect.current.translated?.top ?? 0;
    const isBelow = top > over.rect.top + over.rect.height / 2;
    const index = overIndex === -1 ? target.length : overIndex + (isBelow ? 1 : 0);
    setDrag({
      id,
      columns: {
        ...drag.columns,
        [from]: drag.columns[from].filter((item) => item !== id),
        [to]: [...target.slice(0, index), id, ...target.slice(index)],
      },
    });
  }

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!drag) return;
    const id = String(active.id);
    const status = columnOf(drag.columns, id);
    setDrag(null);
    if (!over || !status) return;
    let order = drag.columns[status];
    const overIndex = order.indexOf(String(over.id));
    if (overIndex !== -1) order = arrayMove(order, order.indexOf(id), overIndex);

    const before = toColumns(tasks)[status];
    if (before.length === order.length && before.every((item, i) => item === order[i])) return;

    const beforeId = order[order.indexOf(id) + 1] ?? null;
    const position = new Map(order.map((item, i) => [item, i]));
    const moved = tasks
      .map((task) => ({
        ...task,
        status: task.id === id ? status : task.status,
        position: position.get(task.id) ?? task.position,
      }))
      .sort((a, b) => a.position - b.position);
    try {
      await mutate(
        async () => {
          await api(`/api/tasks/${id}/move`, { method: "POST", body: { status, beforeId } });
          return api<{ tasks: TaskRow[] }>(`/api/projects/${projectId}/tasks`);
        },
        { optimisticData: { tasks: moved }, rollbackOnError: true, revalidate: false },
      );
    } catch (error) {
      fail(error);
    }
  }

  const dragged = drag && byId.get(drag.id);
  return (
    <>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={findTarget}
        onDragStart={({ active }) => setDrag({ id: String(active.id), columns: toColumns(tasks) })}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <div className="flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-6 sm:px-8 lg:snap-none">
          {STATUSES.map((status) => (
            <Column
              key={status}
              status={status}
              ids={columns[status]}
              onAdd={readOnly ? undefined : () => setCreatingIn(status)}
            >
              {columns[status].map((id) => {
                const task = byId.get(id);
                return (
                  task && (
                    <SortableCard key={id} task={task} disabled={readOnly} onOpen={() => openTask(id)} column={status} />
                  )
                );
              })}
            </Column>
          ))}
        </div>
        {drag && <LetGo onLost={() => setDrag(null)} />}
        <DragOverlay>{dragged && <Card task={dragged} lifted />}</DragOverlay>
      </DndContext>
      {creatingIn && <NewTask status={creatingIn} onClose={() => setCreatingIn(null)} />}
    </>
  );
}

/**
 * dnd-kit reports no end for a drag that is over before the first redraw.
 * Without this the board would hold the card, and ignore the server, until a reload.
 */
function LetGo({ onLost }: { onLost: () => void }) {
  const isLost = useDndContext().active === null;
  useEffect(() => {
    if (isLost) onLost();
  }, [isLost, onLost]);
  return null;
}

function Column({
  status,
  ids,
  onAdd,
  children,
}: {
  status: Status;
  ids: string[];
  onAdd?: () => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      aria-label={STATUS_LABEL[status]}
      className="flex w-72 shrink-0 snap-start flex-col rounded-lg border bg-sunken lg:w-0 lg:min-w-48 lg:flex-1"
    >
      <header className="flex h-11 items-center gap-2 px-3">
        <StatusIcon status={status} />
        <h2 className="text-sm font-semibold">{STATUS_LABEL[status]}</h2>
        <span className="text-sm text-muted tabular-nums">{ids.length}</span>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            aria-label={`New task in ${STATUS_LABEL[status]}`}
            className="ml-auto rounded p-1 text-muted hover:bg-surface hover:text-ink"
          >
            <Plus size={16} />
          </button>
        )}
      </header>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={cx("flex min-h-24 flex-1 flex-col gap-2 rounded-b-lg px-2 pb-2", isOver && "bg-accent-soft/50")}
        >
          {children}
        </ul>
      </SortableContext>
    </section>
  );
}

function SortableCard({
  task,
  disabled,
  onOpen,
  column,
}: {
  task: TaskRow;
  disabled: boolean;
  onOpen: () => void;
  column: Status;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled,
  });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <div
        {...attributes}
        {...listeners}
        role="button"
        tabIndex={0}
        aria-disabled={undefined}
        aria-label={`${task.ref} ${task.title}, ${STATUS_LABEL[column]}`}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !isDragging) return onOpen();
          listeners?.onKeyDown?.(event);
        }}
        className={cx("rounded-md", isDragging && "opacity-35")}
      >
        <Card task={task} />
      </div>
    </li>
  );
}

function Card({ task, lifted }: { task: TaskRow; lifted?: boolean }) {
  return (
    <article
      className={cx(
        "rounded-md border bg-surface p-3 text-left transition-shadow",
        lifted ? "rotate-1 shadow-raised" : "cursor-pointer hover:border-muted/50",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <TaskRef>{task.ref}</TaskRef>
        <PriorityIcon priority={task.priority} />
      </div>
      <p className="mt-1.5 text-sm leading-snug font-medium break-words">{task.title}</p>
      {task.labels.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1">
          {task.labels.map((label) => (
            <Label key={label}>{label}</Label>
          ))}
        </p>
      )}
      {(task.dueDate || task.commentCount > 0 || task.assigneeName) && (
        <div className="mt-2.5 flex h-6 items-center gap-3">
          {task.dueDate && <DueDate day={task.dueDate} done={task.status === "done"} />}
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <MessageSquare size={12} aria-label="Comments" />
              {task.commentCount}
            </span>
          )}
          {task.assigneeName && (
            <span className="ml-auto">
              <Avatar name={task.assigneeName} />
            </span>
          )}
        </div>
      )}
    </article>
  );
}
