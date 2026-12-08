import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
} from "chart.js";

import { Line } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

export default function PointComponent() {
  const { chartColors } = useTheme();

  const data = {
    labels: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July"
    ],

    datasets: [
      {
        label: "Applications",
        data: [12, 19, 8, 15, 34, 51, 33],

        // Line styling
        borderColor: "#22C55E",
        borderWidth: 3,
        tension: 0.4,

        // Point styling
        pointBackgroundColor: "#22C55E",
        pointBorderColor: chartColors.pointBorder,
        pointBorderWidth: 3,
        pointRadius: 6,
        pointHoverRadius: 9,
        pointHoverBackgroundColor: "#4ADE80",
        pointHoverBorderColor: chartColors.pointHoverBorder,

        // Area styling
        fill: true,
        backgroundColor: "rgba(34, 197, 94, 0.08)"
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,

    plugins: {
      title: {
        display: true,
        text: "Monthly Applications",
        color: chartColors.title,
        font: {
          size: 18,
          weight: "600"
        },
        padding: {
          bottom: 24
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
  };

  return (
    <div className="themis-chart-card">
      <Line data={data} options={options} />
    </div>
  );
}
