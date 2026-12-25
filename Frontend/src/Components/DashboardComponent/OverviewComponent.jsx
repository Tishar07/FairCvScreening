import { Card, Row, Col } from "react-bootstrap";
import { ArrowDownRight, ArrowUpRight } from "react-bootstrap-icons";
import { useLanguage } from "../../Hooks/useLanguage";

function OverviewCard({ title, value, percentage, sublabel, color, vsLastMonthLabel }) {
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
                        marginBottom: sublabel ? "6px" : 0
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

                {sublabel && (
                    <small style={{ color: "var(--text-muted)" }}>{sublabel}</small>
                )}
            </Card.Body>
        </Card>
    );
}

export default function OverviewComponent({ overview, isLoading = false }) {
    const { t } = useLanguage();
    const totalApplications = overview?.totalApplications ?? 0;
    const shortlistedCount = overview?.shortlistedCount ?? 0;
    const shortlistRate =
        totalApplications > 0
            ? ((shortlistedCount / totalApplications) * 100).toFixed(1)
            : "0.0";

    const overviewData = [
        {
            title: t("dashboard.totalApplicants"),
            value: isLoading ? "..." : (overview?.totalApplicants ?? 0),
            percentage: isLoading ? "..." : (overview?.totalApplicantsChange ?? "0.0%"),
            sublabel: isLoading ? "" : t("dashboard.totalApplicationsSub", { count: totalApplications }),
            color: "#0d6efd"
        },
        {
            title: t("dashboard.activeJobs"),
            value: isLoading ? "..." : (overview?.activeJobs ?? 0),
            percentage: isLoading ? "..." : (overview?.activeJobsChange ?? "0.0%"),
            sublabel: isLoading ? "" : t("dashboard.openPositionsSub", { count: overview?.totalOpenings ?? 0 }),
            color: "#00c853"
        },
        {
            title: t("dashboard.shortlisted"),
            value: isLoading ? "..." : shortlistedCount,
            percentage: isLoading ? "..." : (overview?.shortlistedChange ?? "0.0%"),
            sublabel: isLoading ? "" : t("dashboard.shortlistRateSub", { rate: shortlistRate }),
            color: "#ffc107"
        },
        {
            title: t("dashboard.avgMatchScore"),
            value: isLoading ? "..." : `${overview?.averageMatchScore ?? 0}%`,
            percentage: isLoading ? "..." : (overview?.averageMatchScoreChange ?? "0.0%"),
            sublabel: isLoading ? "" : t("dashboard.acrossScreenedSub"),
            color: "#a855f7"
        }
    ];

    return (
        <Row className="g-4">
            {overviewData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <OverviewCard {...item} vsLastMonthLabel={t("dashboard.vsLastMonth")} />
                </Col>
            ))}
        </Row>
    );
}
