import EnvoiCache from "./EnvoiCache";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className="admin-panel"><EnvoiCache />{children}</div>;
}
