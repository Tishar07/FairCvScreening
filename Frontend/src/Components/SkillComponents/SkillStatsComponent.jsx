import { Card, Row, Col } from "react-bootstrap";
import { useGetSkillStats } from "../../Hooks/skillHooks/useSkills";
import { useLanguage } from "../../Hooks/useLanguage";

function SkillStats({ title, value, percentage, color, vsLastMonthLabel }) {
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
                    <span style={{ marginRight: "6px" }}>
                        {isNegative ? "↘" : "↗"}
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

export default function SkillStatsComponent() {
    const { t } = useLanguage();
    const { data: stats, isLoading, isError, error } = useGetSkillStats();

    if (isError) {
        return (
            <div className="alert alert-danger">
                {error?.message || t("skills.statsLoadError")}
            </div>
        );
    }

    const skillData = [
        {
            title: t("skills.statTotal"),
            value: isLoading ? "..." : (stats?.totalSkills ?? 0),
            percentage: isLoading ? "..." : (stats?.totalSkillsChange ?? "0.0%"),
            color: "#0d6efd"
        },
        {
            title: t("skills.statUsed"),
            value: isLoading ? "..." : (stats?.usedSkills ?? 0),
            percentage: isLoading ? "..." : (stats?.usedSkillsChange ?? "0.0%"),
            color: "#00c853"
        },
        {
            title: t("skills.statUnused"),
            value: isLoading ? "..." : (stats?.unusedSkills ?? 0),
            percentage: isLoading ? "..." : (stats?.unusedSkillsChange ?? "0.0%"),
            color: "#ffc107"
        }
    ];

    return (
        <Row className="g-4">
            {skillData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <SkillStats {...item} vsLastMonthLabel={t("dashboard.vsLastMonth")} />
                </Col>
            ))}
        </Row>
    );
}
