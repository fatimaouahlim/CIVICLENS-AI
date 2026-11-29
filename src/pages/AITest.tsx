import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Cpu,
  Cloud,
  Sparkles,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";
import {
  analyzeReport,
  getOnDeviceAvailability,
  InferenceMode,
  type AnalyzeReportResult,
} from "@/lib/hybridAI";
import { isFirebaseConfigured } from "@/lib/firebase";

interface TestRunState {
  mode: InferenceMode;
  label: string;
  loading: boolean;
  durationMs: number | null;
  result: AnalyzeReportResult | null;
  error: string | null;
}

const SAMPLE_REPORTS = [
  {
    name: "Exposed Wiring (Safety)",
    title: "Sparking electrical panel near Hostel B stairwell",
    description:
      "Water is leaking from the second-floor ceiling directly onto an open junction box by the Hostel B east stairwell. Students noticed sparks and a burning smell this morning.",
    location: "Hostel B, East Stairwell",
  },
  {
    name: "Broken Projector (Academics)",
    title: "Lecture Hall 3 projector flickering and no HDMI signal",
    description:
      "The ceiling-mounted projector in Lecture Hall 3 keeps shutting off after 5 minutes and the podium HDMI port is loose, disrupting morning classes.",
    location: "Academic Block, Lecture Hall 3",
  },
  {
    name: "Overflowing Bins (Cleanliness)",
    title: "Garbage overflowing behind main cafeteria",
    description:
      "Waste bins behind the student cafeteria have not been cleared for three days, causing strong odors and attracting stray animals.",
    location: "Central Cafeteria Rear Courtyard",
  },
];

const SEVERITY_BADGE_CLASS: Record<string, string> = {
  Low: "bg-slate-100 text-slate-800 border-slate-200",
  Medium: "bg-amber-100 text-amber-900 border-amber-200",
  High: "bg-orange-100 text-orange-900 border-orange-200",
  Critical: "bg-red-100 text-red-900 border-red-200",
};

const AITestPage = () => {
  const [title, setTitle] = useState(SAMPLE_REPORTS[0].title);
  const [description, setDescription] = useState(SAMPLE_REPORTS[0].description);
  const [location, setLocation] = useState(SAMPLE_REPORTS[0].location);
  const [onDeviceStatus, setOnDeviceStatus] = useState<string>("checking...");

  const [runs, setRuns] = useState<Record<string, TestRunState>>({
    [InferenceMode.PREFER_ON_DEVICE]: {
      mode: InferenceMode.PREFER_ON_DEVICE,
      label: "PREFER_ON_DEVICE",
      loading: false,
      durationMs: null,
      result: null,
      error: null,
    },
    [InferenceMode.ONLY_IN_CLOUD]: {
      mode: InferenceMode.ONLY_IN_CLOUD,
      label: "ONLY_IN_CLOUD",
      loading: false,
      durationMs: null,
      result: null,
      error: null,
    },
  });

  useEffect(() => {
    getOnDeviceAvailability().then(setOnDeviceStatus);
  }, []);

  const firebaseReady = isFirebaseConfigured();

  const runMode = async (mode: InferenceMode) => {
    if (!description.trim()) return;

    setRuns((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        loading: true,
        error: null,
      },
    }));

    const startedAt = performance.now();
    try {
      const result = await analyzeReport(
        { title, description, location },
        mode
      );
      const durationMs = Math.round(performance.now() - startedAt);
      setRuns((prev) => ({
        ...prev,
        [mode]: {
          ...prev[mode],
          loading: false,
          durationMs,
          result,
          error: null,
        },
      }));
    } catch (err) {
      const durationMs = Math.round(performance.now() - startedAt);
      const message =
        err instanceof Error ? err.message : "Unknown error occurred.";
      setRuns((prev) => ({
        ...prev,
        [mode]: {
          ...prev[mode],
          loading: false,
          durationMs,
          result: null,
          error: message,
        },
      }));
    }
  };

  const runBoth = async () => {
    await Promise.all([
      runMode(InferenceMode.PREFER_ON_DEVICE),
      runMode(InferenceMode.ONLY_IN_CLOUD),
    ]);
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto max-w-5xl px-4 py-8 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Sparkles className="h-7 w-7 text-primary" />
              Hybrid AI Triage Test Bench
            </h1>
            <p className="text-muted-foreground mt-1">
              Verify Firebase AI Logic structured JSON output across{" "}
              <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                PREFER_ON_DEVICE
              </code>{" "}
              and{" "}
              <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                ONLY_IN_CLOUD
              </code>
              .
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant={firebaseReady ? "secondary" : "destructive"}>
              Firebase: {firebaseReady ? "Configured" : "Not Configured"}
            </Badge>
            <Badge variant="outline">
              Chrome On-Device API: {onDeviceStatus}
            </Badge>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Sample Civic / Campus Report</CardTitle>
            <CardDescription>
              Pick a preset or enter custom report details to test triage analysis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {SAMPLE_REPORTS.map((sample) => (
                <Button
                  key={sample.name}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTitle(sample.title);
                    setDescription(sample.description);
                    setLocation(sample.location);
                  }}
                >
                  {sample.name}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ai-test-title">Title</Label>
                <Input
                  id="ai-test-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short issue headline"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ai-test-location">Location (optional)</Label>
                <Input
                  id="ai-test-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Building or landmark"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ai-test-description">Description</Label>
              <Textarea
                id="ai-test-description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the campus issue in detail..."
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                type="button"
                onClick={() => runMode(InferenceMode.PREFER_ON_DEVICE)}
                disabled={
                  !description.trim() ||
                  runs[InferenceMode.PREFER_ON_DEVICE].loading
                }
              >
                {runs[InferenceMode.PREFER_ON_DEVICE].loading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Cpu className="mr-2 h-4 w-4" />
                )}
                Run PREFER_ON_DEVICE
              </Button>

              <Button
                type="button"
                variant="secondary"
                onClick={() => runMode(InferenceMode.ONLY_IN_CLOUD)}
                disabled={
                  !description.trim() ||
                  runs[InferenceMode.ONLY_IN_CLOUD].loading
                }
              >
                {runs[InferenceMode.ONLY_IN_CLOUD].loading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Cloud className="mr-2 h-4 w-4" />
                )}
                Run ONLY_IN_CLOUD
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={runBoth}
                disabled={
                  !description.trim() ||
                  runs[InferenceMode.PREFER_ON_DEVICE].loading ||
                  runs[InferenceMode.ONLY_IN_CLOUD].loading
                }
              >
                Run Both Modes
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          {[
            runs[InferenceMode.PREFER_ON_DEVICE],
            runs[InferenceMode.ONLY_IN_CLOUD],
          ].map((run) => (
            <Card key={run.mode} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold flex items-center gap-2">
                    {run.mode === InferenceMode.PREFER_ON_DEVICE ? (
                      <Cpu className="h-4 w-4 text-primary" />
                    ) : (
                      <Cloud className="h-4 w-4 text-primary" />
                    )}
                    {run.label}
                  </CardTitle>

                  <div className="flex items-center gap-2">
                    {run.durationMs !== null && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {run.durationMs} ms
                      </span>
                    )}
                    {run.result && (
                      <Badge
                        variant={
                          run.result.inferenceSource === "ON_DEVICE"
                            ? "default"
                            : "secondary"
                        }
                      >
                        {run.result.inferenceSource}
                      </Badge>
                    )}
                  </div>
                </div>
                <CardDescription>
                  Mode: <code>{run.mode}</code>
                </CardDescription>
              </CardHeader>

              <CardContent className="flex-1 space-y-4">
                {run.loading && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running hybrid inference...
                  </div>
                )}

                {!run.loading && run.error && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Inference Error</AlertTitle>
                    <AlertDescription className="break-words text-xs mt-1">
                      {run.error}
                    </AlertDescription>
                  </Alert>
                )}

                {!run.loading && run.result && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">
                        Category: {run.result.category}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={
                          SEVERITY_BADGE_CLASS[run.result.severity] || ""
                        }
                      >
                        Severity: {run.result.severity}
                      </Badge>
                      <Badge variant="outline">
                        Priority: {run.result.priority}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Summary
                      </p>
                      <p className="text-sm">{run.result.summary}</p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Recommended Action
                      </p>
                      <p className="text-sm">{run.result.recommendedAction}</p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Strict JSON Output
                      </p>
                      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
                        {JSON.stringify(run.result, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}

                {!run.loading && !run.result && !run.error && (
                  <p className="text-sm text-muted-foreground py-6">
                    Click &ldquo;Run {run.label}&rdquo; above to inspect the
                    model response and inference source.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </div>
  );
};

export default AITestPage;
