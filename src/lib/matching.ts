import type { ResumeMatchAnalysis } from "@/types/domain";

export interface TransparentMatchInput {
  jobId: string;
  resumeId: string;
  resumeText: string;
  resumeSkills: string[];
  resumeExperienceYears: number | null;
  resumeCurrentRole: string;
  jobTitle: string;
  jobDescription: string;
  jobRequiredSkills: string[];
  jobExperience?: string | null;
  jobLevel?: string | null;
  jobLocation: string;
  preferredLocations?: string[];
}

const COMMON_TECH_SKILLS = [
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Node.js",
  "Python",
  "Java",
  "Go",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "Docker",
  "Kubernetes",
  "AWS",
  "Azure",
  "GCP",
  "Tailwind",
  "GraphQL",
  "REST",
  "Git",
  "CI/CD",
  "HTML",
  "CSS",
  "SQL",
  "Angular",
  "Vue",
  "Django",
  "FastAPI",
  "Spring Boot",
  "C++",
  "C#",
  ".NET",
  "Terraform",
  "Linux",
];

function extractKeywordsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  return COMMON_TECH_SKILLS.filter((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(lower);
  });
}

function parseExperienceYearsRange(expText?: string | null): { min: number; max: number } | null {
  if (!expText) return null;
  const rangeMatch = expText.match(/(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    return { min: Number(rangeMatch[1]), max: Number(rangeMatch[2]) };
  }
  const singleMatch = expText.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:yrs?|years?)/i);
  if (singleMatch) {
    const min = Number(singleMatch[1]);
    return { min, max: min + 3 };
  }
  return null;
}

const LEVEL_RANK: Record<string, number> = {
  internship: 1,
  intern: 1,
  fresher: 1,
  junior: 2,
  "mid-level": 3,
  mid: 3,
  senior: 4,
  lead: 5,
  manager: 5,
  director: 6,
};

function inferRoleLevel(text: string): number {
  const lower = text.toLowerCase();
  for (const [key, rank] of Object.entries(LEVEL_RANK)) {
    if (lower.includes(key)) return rank;
  }
  return 3;
}

export function calculateTransparentMatch(
  input: TransparentMatchInput
): ResumeMatchAnalysis {
  const resumeLower = input.resumeText.toLowerCase();
  const resumeSkillSet = new Set(
    [...input.resumeSkills, ...extractKeywordsFromText(input.resumeText)].map((s) =>
      s.trim().toLowerCase()
    )
  );

  const requiredSkillsRaw =
    input.jobRequiredSkills.length > 0
      ? input.jobRequiredSkills
      : extractKeywordsFromText(`${input.jobTitle} ${input.jobDescription}`);

  const uniqueRequired = Array.from(
    new Map(requiredSkillsRaw.map((s) => [s.trim().toLowerCase(), s.trim()])).values()
  );

  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of uniqueRequired) {
    const key = skill.toLowerCase();
    if (resumeSkillSet.has(key) || resumeLower.includes(key)) {
      matchingSkills.push(skill);
    } else {
      missingSkills.push(skill);
    }
  }

  // 1. Technical Skill Score (50% weight)
  const technicalSkillScore =
    uniqueRequired.length > 0
      ? Math.round((matchingSkills.length / uniqueRequired.length) * 100)
      : 60;

  // 2. Experience Score (25% weight)
  let experienceScore = 70;
  const expRange = parseExperienceYearsRange(input.jobExperience);
  if (expRange && input.resumeExperienceYears !== null) {
    const y = input.resumeExperienceYears;
    if (y >= expRange.min && y <= expRange.max + 2) {
      experienceScore = 95;
    } else if (y >= expRange.min - 1) {
      experienceScore = 75;
    } else if (y > expRange.max + 2) {
      experienceScore = 80;
    } else {
      const gap = Math.max(1, expRange.min - y);
      experienceScore = Math.max(25, Math.round(90 - gap * 20));
    }
  } else if (input.resumeExperienceYears !== null) {
    experienceScore = 75;
  }

  // 3. Job Level Score (15% weight)
  const jobRank = inferRoleLevel(`${input.jobLevel ?? ""} ${input.jobTitle}`);
  const resumeRank = inferRoleLevel(
    `${input.resumeCurrentRole} ${input.resumeExperienceYears ?? ""} years`
  );
  const rankDiff = Math.abs(jobRank - resumeRank);
  const jobLevelScore = rankDiff === 0 ? 95 : rankDiff === 1 ? 75 : Math.max(35, 90 - rankDiff * 25);

  // 4. Location Score (10% weight)
  let locationScore = 75;
  const jobLocLower = input.jobLocation.toLowerCase();
  if (jobLocLower.includes("remote")) {
    locationScore = 100;
  } else if (input.preferredLocations && input.preferredLocations.length > 0) {
    const matchedLoc = input.preferredLocations.some(
      (loc) => loc && jobLocLower.includes(loc.toLowerCase())
    );
    locationScore = matchedLoc ? 100 : 50;
  } else if (
    input.resumeText &&
    jobLocLower
      .split(/[,\s/]+/)
      .some((part) => part.length > 3 && resumeLower.includes(part))
  ) {
    locationScore = 95;
  }

  const overallScore = Math.round(
    technicalSkillScore * 0.5 +
      experienceScore * 0.25 +
      jobLevelScore * 0.15 +
      locationScore * 0.1
  );

  const improvementSuggestions: string[] = [];
  if (missingSkills.length > 0) {
    improvementSuggestions.push(
      `Highlight hands-on experience or projects involving: ${missingSkills.slice(0, 5).join(", ")}.`
    );
  }
  if (experienceScore < 75 && expRange) {
    improvementSuggestions.push(
      `Role lists ${expRange.min}-${expRange.max} years experience; emphasize measurable impact from your strongest projects.`
    );
  }
  if (matchingSkills.length > 0) {
    improvementSuggestions.push(
      `Feature ${matchingSkills.slice(0, 4).join(", ")} prominently near the top of your resume summary.`
    );
  }

  const interviewTopics = [
    ...matchingSkills.slice(0, 3).map((s) => `Deep-dive architecture & practical usage of ${s}`),
    ...missingSkills.slice(0, 2).map((s) => `Foundational concepts and readiness in ${s}`),
    `Role expectations for ${input.jobTitle}`,
  ];

  return {
    jobId: input.jobId,
    resumeId: input.resumeId,
    overallScore,
    technicalSkillScore,
    experienceScore,
    jobLevelScore,
    locationScore,
    matchingSkills,
    missingSkills,
    relevantExperience: input.resumeCurrentRole
      ? [`Current/recent role: ${input.resumeCurrentRole}`]
      : [],
    improvementSuggestions,
    interviewTopics,
    scoringFormula:
      "Overall = (Technical Skills × 50%) + (Experience × 25%) + (Job Level × 15%) + (Location × 10%)",
    analyzedBy: "manual",
    analyzedAt: new Date().toISOString(),
  };
}
