import type {FreeGamesExactRtp, WeightedOutcomeLibraryAnalysis, WeightedOutcomeLibraryFeatureBreakdown} from "@fromstan/pokie-core";

export type StudioBlueprintMathSnapshotView =
    | {
          readonly status: "ok";
          readonly kind: "exact";
          readonly outcomeSpaceSize: string;
          readonly exact: Extract<StudioBlueprintMathPreviewView, {status: "ok"}>;
      }
    | {
          readonly status: "ok";
          readonly kind: "sample";
          readonly outcomeSpaceSize: string;
          readonly requestedRounds: number;
          readonly rounds: number;
          readonly rtp: number;
          readonly hitFrequency: number;
          readonly volatility: number;
          readonly maxWin: number;
          readonly rtpConfidenceInterval95?: {readonly low: number; readonly high: number};
          readonly stopReason?: string;
          readonly note: string;
      }
    | {
          readonly status: "unavailable";
          readonly message: string;
          readonly outcomeSpaceSize?: string;
      };

// Design Game's on-demand exact math preview. "available" means one complete enumeration of the
// current draft finished successfully; it never represents a sampled Simulation and nothing was saved.
// "unavailable" is an ordinary domain state (structurally invalid draft, stateful mechanic with no finite
// exact space, or a space above the preview cap), not a transport failure.
export type StudioBlueprintMathSnapshotJobView =
    | {
          readonly status: "running";
          readonly jobId: string;
          readonly progress: {readonly processed: string; readonly total: string};
      }
    | {
          readonly status: "completed";
          readonly jobId: string;
          readonly progress: {readonly processed: string; readonly total: string};
          readonly result: StudioBlueprintMathSnapshotView;
      }
    | {readonly status: "failed"; readonly jobId: string; readonly error: string}
    | {readonly status: "cancelled"; readonly jobId: string};

export type StudioBlueprintMathPreviewView =
    | {
          readonly status: "ok";
          readonly outcomeCount: number;
          readonly totalWeight: number;
          readonly stake: number;
          readonly analysis: WeightedOutcomeLibraryAnalysis;
          /** Feature triggers in the paid-spin records; see BlueprintMathAnalysis. */
          readonly featureBreakdown: WeightedOutcomeLibraryFeatureBreakdown;
          /** Exact total RTP derived from additive free-game triggers, when available. */
          readonly freeGamesRtp: FreeGamesExactRtp;
          readonly generatedAt: string;
          readonly maxOutcomes: number;
          readonly note?: string;
      }
    | {
          readonly status: "unavailable";
          readonly message: string;
          readonly outcomeSpaceSize?: string;
      };
