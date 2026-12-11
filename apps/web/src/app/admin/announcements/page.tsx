import { db } from "@/server/db";
import { listAnnouncements } from "@/server/admin/announcements";
import { pageStaff } from "@/server/page-auth";
import { Card, Page, Table, fmtDateTime, fmtNum, td } from "@/components/admin/console/ui";
import { AnnouncementForm } from "@/components/admin/console/AnnouncementForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Announcements · Admin" };

/** Broadcast to everyone, all business members, or staff: an in-app notification plus a phone push. */
export default async function AnnouncementsPage() {
  await pageStaff("/admin/announcements");
  const rows = await listAnnouncements(db);
  return (
    <Page title="Announcements" intro="Sends an in-app notification to every recipient, and a push to their phones (Android app). Users who turned announcements off are skipped. Write it in the language your users read.">
      <AnnouncementForm />
      <Card title="Sent">
        <Table head={["Sent (UTC)", "Title", "Audience", "Recipients", "By"]} empty={!rows.length}>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className={`${td} whitespace-nowrap`}>{fmtDateTime(a.createdAt)}</td>
              <td className={td}><strong>{a.title}</strong><span className="block max-w-xl text-xs text-text-muted">{a.body}</span>{a.url && <span className="block text-xs text-link">{a.url}</span>}</td>
              <td className={td}>{a.audience}</td><td className={`${td} tabular-nums`}>{fmtNum(a.recipients)}</td><td className={td}>{a.author ? `@${a.author}` : "—"}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </Page>
  );
}
