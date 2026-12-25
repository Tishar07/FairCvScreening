import { useMemo } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
} from "chart.js";
import { Line } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Title,
    Tooltip,
    Legend
);

export default function PointComponent({ monthlyApplications = [], isLoading = false }) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();

    const hasAnyData = monthlyApplications.some((item) => item.total > 0);

    const data = useMemo(
        () => ({
            labels: monthlyApplications.map((item) => item.label),
            datasets: [
                {
                    label: t("dashboard.totalApplications"),
                    data: monthlyApplications.map((item) => item.total),
                    borderColor: "#3B82F6",
                    borderWidth: 3,
                    tension: 0.35,
                    pointBackgroundColor: "#3B82F6",
                    pointBorderColor: chartColors.pointBorder,
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: "#60A5FA",
                    pointHoverBorderColor: chartColors.pointHoverBorder,
                    fill: true,
                    backgroundColor: "rgba(59, 130, 246, 0.10)"
                },
                {
                    label: t("status.Shortlisted"),
                    data: monthlyApplications.map((item) => item.shortlisted),
                    borderColor: "#22C55E",
                    borderWidth: 3,
                    tension: 0.35,
                    pointBackgroundColor: "#22C55E",
                    pointBorderColor: chartColors.pointBorder,
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: "#4ADE80",
                    pointHoverBorderColor: chartColors.pointHoverBorder,
                    fill: true,
                    backgroundColor: "rgba(34, 197, 94, 0.08)"
                }
            ]
        }),
        [monthlyApplications, chartColors.pointBorder, chartColors.pointHoverBorder, t]
    );

    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: "index",
                intersect: false
            },
            plugins: {
                title: {
                    display: true,
                    text: t("dashboard.monthlyTitle"),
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
                    position: "top",
                    labels: {
                        color: chartColors.text,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
                        padding: 16
                    }
                },
                tooltip: {
                    backgroundColor: chartColors.tooltipBg,
                    titleColor: chartColors.tooltipTitle,
                    bodyColor: chartColors.tooltipBody,
                    borderColor: chartColors.tooltipBorder,
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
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
                    ticks: {
                        color: chartColors.text,
                        precision: 0,
                        padding: 8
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
        [chartColors, t]
    );

    return (
        <div className="themis-chart-card d-flex flex-column" style={{ height: "100%" }}>
            {isLoading ? (
                <div className="m-auto" style={{ color: "var(--text-muted)" }}>
                    {t("dashboard.loadingMonthly")}
                </div>
            ) : !hasAnyData ? (
                <div className="m-auto text-center" style={{ color: "var(--text-muted)" }}>
                    <i className="bi bi-graph-up fs-3 d-block mb-2" aria-hidden="true"></i>
                    {t("dashboard.noMonthlyData")}
                </div>
            ) : (
                <div className="flex-grow-1" style={{ position: "relative", minHeight: 0 }}>
                    <Line data={data} options={options} />
                </div>
            )}
        </div>
    );
}
