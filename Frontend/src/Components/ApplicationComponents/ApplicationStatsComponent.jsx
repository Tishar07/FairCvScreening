import { Card, Row, Col } from "react-bootstrap";
import { useGetApplications } from "../../Hooks/applicantHooks/useApplicants";
import { useLanguage } from "../../Hooks/useLanguage";

function ApplicationStats({ title, value, percentage, color, ofApplicationsLabel }) {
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
                    <span style={{ marginRight: "6px" }}>↗</span>
                    <span className="fw-semibold">{percentage}</span>
                    <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>
                        {ofApplicationsLabel}
                    </span>
                </Card.Text>
            </Card.Body>
        </Card>
    );
}

export default function ApplicationStatsComponent() {
    const { t } = useLanguage();
    const { data } = useGetApplications(0, 100);
    const items = data?.items ?? [];
    const totalApplications = data?.total ?? items.length;

    const shortlistedCount = items.filter(
        (item) => (item.status || "").toLowerCase() === "shortlisted"
    ).length;

    const pendingCount = items.filter(
        (item) => (item.status || "").toLowerCase() === "pending"
    ).length;

    const rejectedCount = items.filter(
        (item) => (item.status || "").toLowerCase() === "rejected"
    ).length;

    const toShare = (count) => {
        if (!totalApplications) return "0.0%";
        return `${((count / totalApplications) * 100).toFixed(1)}%`;
    };

    const applicationStatsData = [
        {
            title: t("apps.statTotal"),
            value: totalApplications,
            percentage: totalApplications > 0 ? "100%" : "0.0%",
            color: "#0d6efd"
        },
        {
            title: t("apps.statShortlisted"),
            value: shortlistedCount,
            percentage: toShare(shortlistedCount),
            color: "#00c853"
        },
        {
            title: t("apps.statPending"),
            value: pendingCount,
            percentage: toShare(pendingCount),
            color: "#ffc107"
        },
        {
            title: t("apps.statRejected"),
            value: rejectedCount,
            percentage: toShare(rejectedCount),
            color: "#ff0707ff"
        }
    ];

    return (
        <Row className="g-4">
            {applicationStatsData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <ApplicationStats {...item} ofApplicationsLabel={t("apps.ofApplications")} />
                </Col>
            ))}
        </Row>
    );
}
