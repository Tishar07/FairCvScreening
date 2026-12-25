import { useMemo } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const BUCKET_COLORS = ["#EF4444", "#F97316", "#FACC15", "#3B82F6", "#22C55E"];

export default function ScoreDistributionComponent({
    scoreDistribution = [],
    isLoading = false
}) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();
    const total = scoreDistribution.reduce((sum, bucket) => sum + (bucket.count ?? 0), 0);

    const data = useMemo(
        () => ({
            labels: scoreDistribution.map((bucket) => bucket.range),
            datasets: [
                {
                    label: t("dashboard.candidates"),
                    data: scoreDistribution.map((bucket) => bucket.count),
                    backgroundColor: BUCKET_COLORS,
                    borderRadius: 8,
                    borderSkipped: false,
                    barPercentage: 0.65
                }
            ]
        }),
        [scoreDistribution, t]
    );

    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: t("dashboard.scoreDistTitle"),
                    color: chartColors.title,
                    font: {
                        size: 18,
                        weight: "600"
                    },
                    padding: {
                        bottom: 18
                    }
                },
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: chartColors.tooltipBg,
                    titleColor: chartColors.tooltipTitle,
                    bodyColor: chartColors.tooltipBody,
                    borderColor: chartColors.tooltipBorder,
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        label: (context) => {
                            const value = Number(context.raw ?? 0);
                            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
                            return ` ${t("dashboard.candidates")}: ${value} (${pct}%)`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    title: {
                        display: true,
                        text: t("dashboard.scoreBracket"),
                        color: chartColors.text
                    },
                    ticks: {
                        color: chartColors.text,
                        font: {
                            size: 12
                        }
                    },
                    grid: {
                        display: false
                    },
                    border: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: t("dashboard.applicants"),
                        color: chartColors.text
                    },
                    ticks: {
                        color: chartColors.text,
                        precision: 0
                    },
                    grid: {
                        color: chartColors.grid
                    },
                    border: {
                        display: false
                    }
                }
            }
        }),
        [chartColors, total, t]
    );

    return (
        <div className="themis-chart-card d-flex flex-column" style={{ height: "100%" }}>
            {isLoading ? (
                <div className="m-auto" style={{ color: "var(--text-muted)" }}>
                    {t("dashboard.loadingScoreDist")}
                </div>
            ) : total === 0 ? (
                <div className="m-auto text-center" style={{ color: "var(--text-muted)" }}>
                    <i className="bi bi-bar-chart fs-3 d-block mb-2" aria-hidden="true"></i>
                    {t("dashboard.noScoreDist")}
                </div>
            ) : (
                <div className="flex-grow-1" style={{ position: "relative", minHeight: 0 }}>
                    <Bar data={data} options={options} />
                </div>
            )}
        </div>
    );
}
