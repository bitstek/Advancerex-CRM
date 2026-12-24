import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";

import PageHeader from "../components/PageHeader";
import Button from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import type { NavItem } from "../routes/navigation";

export default function ModulePlaceholderPage({ item }: { item: NavItem }) {
  const Icon = item.icon ?? Compass;

  return (
    <div>
      <PageHeader
        eyebrow={`${item.phase} · Scheduled module`}
        title={item.label}
        description={`The ${item.label.toLowerCase()} workspace is scaffolded in the navigation shell and will be connected to /v2/${item.id} in ${item.phase}.`}
      />
      <Card>
        <EmptyState
          icon={Icon}
          badge={item.phase}
          title={`${item.label} module is ready for ${item.phase}`}
          description="This screen is part of the Phase 1A UI foundation. Once database schemas and API contracts are implemented, live tables, forms, and actions will render here."
          action={
            <Link to="/dashboard">
              <Button variant="secondary">
                <ArrowLeft size={15} />
                Back to dashboard
              </Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
