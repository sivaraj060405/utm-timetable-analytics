import { useEffect, useRef, useState } from "react";

type ChartTableCell = string | number | { role: string };
type ChartTable = ChartTableCell[][];

type GoogleChartOptions = Record<string, unknown>;

type GoogleVisualizationChart = {
  draw: (data: unknown, options: GoogleChartOptions) => void;
};

type GoogleApi = {
  charts: {
    load: (version: string, options: { packages: string[] }) => void;
    setOnLoadCallback: (callback: () => void) => void;
  };
  visualization: {
    arrayToDataTable: (rows: ChartTable) => unknown;
    ColumnChart: new (element: HTMLElement) => GoogleVisualizationChart;
    BarChart: new (element: HTMLElement) => GoogleVisualizationChart;
    PieChart: new (element: HTMLElement) => GoogleVisualizationChart;
  };
};

declare global {
  interface Window {
    google?: GoogleApi;
  }
}

let googleChartsPromise: Promise<GoogleApi> | null = null;

function loadGoogleCharts() {
  if (googleChartsPromise) return googleChartsPromise;

  googleChartsPromise = new Promise<GoogleApi>((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      callback();
    };
    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error("Google Charts loading timed out.")));
    }, 10000);

    function initialiseCharts() {
      if (!window.google) {
        finish(() => reject(new Error("Google Charts did not initialise.")));
        return;
      }
      try {
        window.google.charts.load("current", { packages: ["corechart"] });
        window.google.charts.setOnLoadCallback(() => finish(() => resolve(window.google!)));
      } catch {
        finish(() => reject(new Error("Google Charts could not be initialised.")));
      }
    }

    let existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-google-charts="loader"]',
    );
    if (existingScript?.dataset.status === "error") {
      existingScript.remove();
      existingScript = null;
    }

    if (existingScript) {
      if (window.google) initialiseCharts();
      else existingScript.addEventListener("load", initialiseCharts, { once: true });
      existingScript.addEventListener(
        "error",
        () => finish(() => reject(new Error("Google Charts could not be loaded."))),
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.gstatic.com/charts/loader.js";
    script.async = true;
    script.dataset.googleCharts = "loader";
    script.addEventListener(
      "load",
      () => {
        script.dataset.status = "loaded";
        initialiseCharts();
      },
      { once: true },
    );
    script.addEventListener(
      "error",
      () => {
        script.dataset.status = "error";
        finish(() => reject(new Error("Google Charts could not be loaded.")));
      },
      { once: true },
    );
    document.head.appendChild(script);
  });

  googleChartsPromise.catch(() => {
    googleChartsPromise = null;
  });
  return googleChartsPromise;
}

export type ChartType = "ColumnChart" | "BarChart" | "PieChart";

/** Shown when Google Charts cannot load (offline, blocked, timed out): the same numbers as text. */
function ChartDataFallback({ type, data }: { type: ChartType; data: ChartTable }) {
  const rows = data.slice(1).filter((row) => typeof row[1] === "number");
  const highestValue = Math.max(1, ...rows.map((row) => Number(row[1])));
  const colors = ["#103563", "#2563A6", "#4D83BB", "#76A7D6", "#9BC3E6", "#55728F"];

  return (
    <div className={`chart-fallback chart-fallback-${type.toLowerCase()}`}>
      <p>Google Charts is unavailable. Calculated data is shown below.</p>
      <div>
        {rows.map((row, index) => (
          <span className="fallback-data-row" key={`${String(row[0])}-${index}`}>
            <small>
              <i style={{ background: colors[index % colors.length] }} />
              {String(row[0])}
            </small>
            {type !== "PieChart" ? (
              <b>
                <i style={{ width: `${(Number(row[1]) / highestValue) * 100}%` }} />
                <em>{Number(row[1])}</em>
              </b>
            ) : (
              <strong>{Number(row[1])}</strong>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/** :Google Charts API participant (SRS Table 5.1). */
export default function GoogleChart({
  type,
  data,
  options,
  empty,
  label,
}: {
  type: ChartType;
  data: ChartTable;
  options: GoogleChartOptions;
  empty: boolean;
  /** Accessible name of the chart. */
  label?: string;
}) {
  const chartElement = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (empty) {
      setState("ready");
      return;
    }

    let active = true;
    let observer: ResizeObserver | undefined;
    let fallbackResizeHandler: (() => void) | undefined;
    setState("loading");

    loadGoogleCharts()
      .then((google) => {
        if (!active || !chartElement.current) return;

        const draw = () => {
          if (!chartElement.current) return;
          try {
            const ChartConstructor = google.visualization[type];
            const chart = new ChartConstructor(chartElement.current);
            const table = google.visualization.arrayToDataTable(data);
            chart.draw(table, options);
            if (active) setState("ready");
          } catch {
            if (active) setState("error");
          }
        };

        draw();
        if (typeof ResizeObserver !== "undefined") {
          observer = new ResizeObserver(draw);
          observer.observe(chartElement.current);
        } else {
          fallbackResizeHandler = draw;
          window.addEventListener("resize", fallbackResizeHandler);
        }
      })
      .catch(() => {
        if (active) setState("error");
      });

    return () => {
      active = false;
      observer?.disconnect();
      if (fallbackResizeHandler) {
        window.removeEventListener("resize", fallbackResizeHandler);
      }
    };
  }, [data, empty, options, type]);

  if (empty) {
    return <div className="chart-empty">No timetable data is available for this chart.</div>;
  }

  return (
    <div className="google-chart-wrap">
      {state === "loading" && <div className="chart-loading">Loading chart…</div>}
      {state === "error" && <ChartDataFallback type={type} data={data} />}
      <div
        ref={chartElement}
        className="google-chart"
        role="img"
        aria-label={`${label ?? (type === "PieChart" ? "Distribution" : "Comparison")} chart`}
      />
    </div>
  );
}
