import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { dailyTasks } from "@/db/schema";
import { DailyTaskList } from "@/components/app/daily-task-list";

export default async function AFairePage() {
  const db = getDb();
  const tasks = await db.select().from(dailyTasks).orderBy(asc(dailyTasks.createdAt));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-tight md:text-[1.75rem]">À faire</h1>
        <p className="text-sm text-muted-foreground">Les tâches à ne pas oublier</p>
      </div>

      <DailyTaskList tasks={tasks} />
    </div>
  );
}
