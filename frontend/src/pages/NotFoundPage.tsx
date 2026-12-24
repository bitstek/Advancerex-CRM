import { ArrowLeft, FileQuestion } from "lucide-react";
import { Link } from "react-router-dom";

import Button from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card>
        <EmptyState
          icon={FileQuestion}
          badge="404"
          title="Page not found"
          description="The route you requested does not exist in this workspace."
          action={
            <Link to="/dashboard">
              <Button>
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
