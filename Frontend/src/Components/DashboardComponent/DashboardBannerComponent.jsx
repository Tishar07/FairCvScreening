import Button from "react-bootstrap/Button";
import { ArrowClockwise } from "react-bootstrap-icons";

export default function DashboardBannerComponent({
    months = 6,
    onMonthsChange,
    onRefresh,
    isFetching = false
}) {
    return (
        <div className="fluid-container d-flex flex-wrap align-items-center justify-content-between gap-3 text-body">
            <div className="p-3">
                <h1 className="h3 fw-bold mb-1">Dashboard Overview</h1>
                <p className="mb-0" style={{ color: "var(--text-muted)", fontSize: "0.95rem" }}>
                    Real-time hiring pipeline, match quality, and screening metrics
                </p>
            </div>

            <div className="d-flex align-items-center gap-2 px-3">
                <div className="btn-group btn-group-sm" role="group" aria-label="Trend timeframe">
                    <Button
                        type="button"
                        variant={months === 6 ? "primary" : "outline-secondary"}
                        onClick={() => onMonthsChange?.(6)}
                    >
                        6 Months
                    </Button>
                    <Button
                        type="button"
                        variant={months === 12 ? "primary" : "outline-secondary"}
                        onClick={() => onMonthsChange?.(12)}
                    >
                        12 Months
                    </Button>
                </div>

                <Button
                    type="button"
                    variant="outline-secondary"
                    size="sm"
                    onClick={onRefresh}
                    disabled={isFetching}
                    className="d-inline-flex align-items-center gap-1"
                >
                    <ArrowClockwise size={14} aria-hidden="true" />
                    {isFetching ? "Refreshing..." : "Refresh"}
                </Button>
            </div>
        </div>
    );
}
