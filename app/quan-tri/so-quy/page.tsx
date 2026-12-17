import { z } from "zod";
import { requireStaffPage } from "../../../lib/supabase/server";
import { demand, id, localTime, money, runOperation, text } from "../../../lib/server/db/ops";
import { getWorkspacePool } from "../../../lib/server/db/workspace-pool";
import PortalRecordPage from "../../_components/PortalRecordPage";
import { Fields, Grid, Panel, Result, Select, type Query } from "../Operations";
import { formatCurrency as vnd } from "../../tai-chinh/_lib/finance";
const path = "/quan-tri/so-quy";
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), amount: money }),
  z.object({ action: z.literal("close"), session: id, amount: money, note: z.string().trim().max(300) }),
  z.object({
    action: z.literal("entry"),
    session: id,
    amount: money.pipe(z.number().positive()),
    direction: z.enum(["Thu", "Chi"]),
    reason: text(160),
  }),
  z.object({ action: z.literal("accept"), session: id }),
]);
async function save(form: FormData) {
  "use server";
  await runOperation("cash:operate", path, input, form, async (db, d, actor) => {
    if (d.action === "open") {
      await db.query("INSERT INTO public.cash_sessions(cashier,opening) VALUES($1,$2)", [actor.id, d.amount]);
      return;
    }
    if (d.action === "accept") {
      demand(actor.role === "manager" || actor.role === "accountant");
      demand(
        (
          await db.query(
            `UPDATE public.cash_sessions SET accepted_at=now(),accepted_by=$2 WHERE id=$1 AND cashier<>$2 AND closed_at IS NOT NULL AND accepted_at IS NULL`,
            [d.session, actor.id],
          )
        ).rowCount,
      );
      return;
    }
    demand(
      (
        await db.query(
          "SELECT id FROM public.cash_sessions WHERE id=$1 AND cashier=$2 AND closed_at IS NULL FOR UPDATE",
          [d.session, actor.id],
        )
      ).rowCount,
    );
    if (d.action === "entry")
      await db.query("INSERT INTO public.cash_movements(session_id,amount,reason) VALUES($1,$2,$3)", [
        d.session,
        d.direction === "Thu" ? d.amount : -d.amount,
        d.reason,
      ]);
    else
      demand(
        (
          await db.query(
            `UPDATE public.cash_sessions SET closed_at=now(),counted=$2,note=$3 WHERE id=$1
      AND ($3<>'' OR opening+coalesce((SELECT sum(amount) FROM public.cash_movements WHERE session_id=$1),0)=$2)`,
            [d.session, d.amount, d.note],
          )
        ).rowCount,
        "Cần giải thích chênh lệch trước khi bàn giao.",
      );
  });
}
export default async function Cash({ searchParams }: { searchParams: Promise<Query> }) {
  const actor = await requireStaffPage("cash:operate");
  const db = getWorkspacePool();
  const viewAll = actor.role !== "ticket_agent";
  const { rows } = await db.query(
    `SELECT c.*,p.display_name,c.opening+coalesce(sum(m.amount),0) AS expected FROM public.cash_sessions c
    JOIN public.app_user_profiles p ON p.auth_user_id=c.cashier LEFT JOIN public.cash_movements m ON m.session_id=c.id
    WHERE c.cashier=$1 OR $2 GROUP BY c.id,p.display_name ORDER BY c.closed_at IS NULL DESC,c.id DESC LIMIT 100`,
    [actor.id, viewAll],
  );
  const current = rows.find((x) => x.cashier === actor.id && !x.closed_at);
  const moves = current
    ? (await db.query("SELECT * FROM public.cash_movements WHERE session_id=$1 ORDER BY id DESC", [current.id]))
        .rows
    : [];
  return (
    <PortalRecordPage
      activePath="/quan-tri"
      title="Sổ quỹ tiền mặt"
      subtitle="Thu và hoàn tiền vé tự động ghi sổ trong ca. Chỉ nhập tay các khoản ngoài vé."
    >
      <Result query={await searchParams} />
      {!current ? (
        <Panel title="Mở ca">
          <Fields save={save} hidden={{ action: "open" }} button="Mở ca">
            <label>
              Tiền đầu ca (đ)
              <input name="amount" type="number" min="0" required />
            </label>
          </Fields>
        </Panel>
      ) : (
        <Panel title={"Ca #" + current.id + " · Tồn quỹ dự kiến " + vnd(Number(current.expected))}>
          <Grid
            names={["Thời gian", "Mã vé", "Nội dung", "Số tiền"]}
            rows={moves.map((x) => [
              localTime(x.created_at),
              x.booking_id ?? "—",
              x.reason,
              vnd(Number(x.amount)),
            ])}
          />
          <Fields save={save} hidden={{ action: "entry", session: current.id }} button="Ghi sổ">
            <Select name="direction" label="Loại" options={["Thu", "Chi"]} />
            <label>
              Nội dung
              <input name="reason" required />
            </label>
            <label>
              Số tiền (đ)
              <input name="amount" type="number" min="1" required />
            </label>
          </Fields>
          <Fields save={save} hidden={{ action: "close", session: current.id }} button="Chốt và bàn giao">
            <label>
              Tiền kiểm đếm (đ)
              <input name="amount" type="number" min="0" required />
            </label>
            <label>
              Giải trình nếu lệch
              <input name="note" maxLength={300} />
            </label>
          </Fields>
        </Panel>
      )}
      <Panel title="Đối chiếu ca">
        <Grid
          names={["Ca", "Nhân viên", "Mở ca", "Dự kiến", "Thực tế", "Lệch", "Bàn giao"]}
          rows={rows.map((x) => [
            x.id,
            x.display_name,
            localTime(x.opened_at),
            vnd(Number(x.expected)),
            x.closed_at ? vnd(Number(x.counted)) : "—",
            x.closed_at ? (
              <div key={x.id}>
                {vnd(Number(x.counted) - Number(x.expected))}
                <small>{x.note}</small>
              </div>
            ) : (
              "—"
            ),
            x.accepted_at ? (
              "Đã nhận"
            ) : !x.closed_at ? (
              "Đang mở"
            ) : viewAll && x.cashier !== actor.id ? (
              <Fields
                key={x.id}
                save={save}
                hidden={{ action: "accept", session: x.id }}
                button="Xác nhận nhận tiền"
              />
            ) : (
              "Chờ nhận"
            ),
          ])}
        />
      </Panel>
    </PortalRecordPage>
  );
}
