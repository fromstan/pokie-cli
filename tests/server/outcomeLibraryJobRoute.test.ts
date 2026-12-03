import {matchOutcomeLibraryGenerationJobRoute} from "../../server/outcomeLibrary/outcomeLibraryGenerationJobRoute.js";

describe("Outcome Library generation job route", () => {
    it("serves UUID and legacy ids with their actions", () => {
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/4ec677b3-0521-420e-a456-bcd9a3d6b270")).toEqual({
            id: "4ec677b3-0521-420e-a456-bcd9a3d6b270",
        });
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/job_1/cancel")).toEqual({id: "job_1", action: "cancel"});
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/job_1/resume")).toEqual({id: "job_1", action: "resume"});
    });

    it("does not claim malformed, traversal-shaped, or unrelated paths", () => {
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/..%2F..%2Fetc")).toBeUndefined();
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/%00")).toBeUndefined();
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/%E0%A4%A")).toBeUndefined();
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs/job_1/other")).toBeUndefined();
        expect(matchOutcomeLibraryGenerationJobRoute("/api/project/outcome-libraries/generate/jobs")).toBeUndefined();
    });
});
