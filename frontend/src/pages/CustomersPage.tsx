import {
  AlertTriangle,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import PageHeader from "../components/PageHeader";
import Avatar from "../components/ui/Avatar";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import TextField from "../components/ui/TextField";
import { useApp } from "../context/AppContext";
import {
  createCustomerV2,
  fetchCustomersV2,
  type CustomerRecord,
} from "../services/sales.service";

export default function CustomersPage() {
  const { user } = useApp();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const handle = window.setTimeout(() => {
      setLoading(true);
      fetchCustomersV2(search)
        .then((res) => {
          if (active) setCustomers(res.items);
        })
        .catch((err) => {
          if (active) {
            setToast(
              err instanceof Error ? err.message : "Could not load customers."
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [search]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Customer name is required.");
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError("Provide at least an email or phone number.");
      return;
    }

    try {
      const created = await createCustomerV2(user?.csrf ?? "", {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
      });
      setCustomers((prev) => [created, ...prev]);
      setModalOpen(false);
      setName("");
      setEmail("");
      setPhone("");
      setCity("");
      setToast(
        created.duplicateWarning
          ? `Customer added. Duplicate notice: ${created.duplicateWarning}`
          : `Customer "${created.name}" added.`
      );
      window.setTimeout(() => setToast(null), 4500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create customer."
      );
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Sales · Phase 5"
        title="Customers"
        description="Broker-scoped customer directory. Contact fields are masked in search results to protect customer privacy."
        actions={
          <Button
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} />
            New customer
          </Button>
        }
      />

      {toast && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <Card>
        <CardHeader className="flex-col gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <CardTitle>Customer directory</CardTitle>
            <CardDescription>
              Duplicate emails or phones are flagged automatically on creation.
            </CardDescription>
          </div>
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer..."
              className="h-9 w-64 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-400 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
        </CardHeader>

        {loading ? (
          <CardContent className="py-10 text-center text-xs text-slate-500">
            Loading customers...
          </CardContent>
        ) : customers.length === 0 ? (
          <CardContent>
            <EmptyState
              icon={Users}
              title="No customers yet"
              description="Add your first customer to start creating leads and quotations."
              action={
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus size={14} />
                  Add customer
                </Button>
              }
            />
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-4 py-3">Email (masked)</th>
                  <th className="px-4 py-3">Phone (masked)</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-6 py-3 text-right">Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/45"
                  >
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={c.name} size="sm" tone="navy" />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {c.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {c.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {c.maskedEmail || "—"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {c.maskedPhone || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {c.city || "—"}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Badge tone="neutral">v{c.version}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="POST /v2/customers"
        title="Add customer"
        description="Create a customer record in this broker workspace. Likely duplicates are flagged automatically."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-customer-form">
              Save customer
            </Button>
          </>
        }
      >
        <form
          id="create-customer-form"
          onSubmit={handleCreate}
          className="space-y-4"
          noValidate
        >
          <TextField
            label="Full name / Business name"
            placeholder="e.g. Aarav Motors Pvt Ltd"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Email"
            type="email"
            placeholder="contact@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leadingIcon={<Mail size={16} />}
          />
          <TextField
            label="Phone"
            type="tel"
            placeholder="9876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            leadingIcon={<Phone size={16} />}
          />
          <TextField
            label="City (optional)"
            placeholder="Hyderabad"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            leadingIcon={<MapPin size={16} />}
          />
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
