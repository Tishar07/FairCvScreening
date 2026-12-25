import { Card, Row, Col } from "react-bootstrap";
import { ArrowDownRight, ArrowUpRight } from "react-bootstrap-icons";
import { useGetJobStats } from "../../Hooks/jobHooks/useJobs";
import { useLanguage } from "../../Hooks/useLanguage";

function JobStats({ title, value, percentage, color, vsLastMonthLabel }) {
    const isNegative = String(percentage).startsWith("-");

    return (
        <Card
            className="h-100 themis-card"
            style={{
                borderLeft: `4px solid ${color}`,
                overflow: "hidden"
            }}
        >
            <Card.Header
                className="themis-card-header fs-5 fw-semibold"
                style={{
                    color: color,
                    padding: "18px 20px"
                }}
            >
                {title}
            </Card.Header>

            <Card.Body style={{ padding: "24px 20px" }}>
                <Card.Title
                    style={{
                        color: "var(--text-strong)",
                        fontSize: "2.5rem",
                        fontWeight: "700",
                        marginBottom: "8px"
                    }}
                >
                    {value}
                </Card.Title>

                <Card.Text
                    style={{
                        color: color,
                        fontSize: "0.95rem",
                        marginBottom: 0
                    }}
                >
                    <span className="d-inline-flex align-items-center me-1">
                        {isNegative ? (
                            <ArrowDownRight size={14} aria-hidden="true" />
                        ) : (
                            <ArrowUpRight size={14} aria-hidden="true" />
                        )}
                    </span>
                    <span className="fw-semibold">{percentage}</span>
                    <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>
                        {vsLastMonthLabel}
                    </span>
                </Card.Text>
            </Card.Body>
        </Card>
    );
}

export default function JobStatsComponent() {
    const { t } = useLanguage();
    const { data: stats, isLoading, isError, error } = useGetJobStats();

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || t("jobs.statsLoadError")}
            </div>
        );
    }

    const jobData = [
        {
            title: t("jobs.statTotal"),
            value: isLoading ? "..." : (stats?.totalJobs ?? 0),
            percentage: isLoading ? "..." : (stats?.totalJobsChange ?? "0.0%"),
            color: "#0d6efd"
        },
        {
            title: t("jobs.statActive"),
            value: isLoading ? "..." : (stats?.activeJobs ?? 0),
            percentage: isLoading ? "..." : (stats?.activeJobsChange ?? "0.0%"),
            color: "#00c853"
        },
        {
            title: t("jobs.statClosed"),
            value: isLoading ? "..." : (stats?.closedJobs ?? 0),
            percentage: isLoading ? "..." : (stats?.closedJobsChange ?? "0.0%"),
            color: "#ff0707ff"
        }
    ];

    return (
        <Row className="g-4">
            {jobData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <JobStats {...item} vsLastMonthLabel={t("dashboard.vsLastMonth")} />
                </Col>
            ))}
        </Row>
    );
}
