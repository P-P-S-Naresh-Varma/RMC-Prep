import { RMC_QUESTIONS } from '../src/data/rmcCurriculum.ts';
import type { QuestionItem } from '../src/lib/types.ts';

export interface ServerQuestionKey {
  correctIndices: number[];
  explanation: string;
  variantNote?: string;
  referenceUrl?: string;
}

export const RMC_QUESTION_KEYS: Record<string, ServerQuestionKey> = {
  q_001: {
    correctIndices: [3],
    explanation:
      'An assessment template supports only one selected assessment activity type. Create separate Design Review and Certify templates and plans, then initiate each from its applicable plan.',
    referenceUrl:
      'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/26b/fafrc/create-or-edit-an-assessment-template.html',
  },
  q_002: {
    correctIndices: [0],
    explanation:
      'Controls imported for Audit Test assessments must have both the Assessment Flag and Audit Testing Flag set to "Y".',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_003: {
    correctIndices: [3],
    explanation:
      'Assigning the Control Approver role establishes an approval path, so submitted controls enter "In Review" until an authorized approver approves them.',
    variantNote: 'Some dump variants also attribute review gating to Control Reviewer assignments.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_004: {
    correctIndices: [1, 2, 3],
    explanation:
      'Perspectives classify FRC objects, model regional/organizational hierarchies, and enforce data security. Functional security and user privileges come from roles, not perspectives.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_005: {
    correctIndices: [0],
    explanation:
      'After mapping a risk to a control, Risk Management synchronization jobs must run before the relationship and related control access propagate to the Risk Owner.',
    variantNote: 'Source dump variant also cites C (role privileges) in one version.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_006: {
    correctIndices: [0],
    explanation:
      'Access Point identifies users with the specified access point, and Fusion Access Condition filters by Fusion attributes such as Operating Unit.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/26a/index.html',
  },
  q_007: {
    correctIndices: [0],
    explanation:
      'Execute the supplier Average Function first (1), compare delivered Average Value < Invoice Amount (3), then restrict to USD (2) so the average reflects the supplier\'s full invoice population.',
    variantNote: 'Source variants conflict: exam.pdf/study guide list 1,3,2; legacy Q015 lists 1,2,3 and Q080 lists 2,1,3.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_008: {
    correctIndices: [2, 4],
    explanation:
      'Combine "Invoice Amount" equal to itself and "Invoice Number" equal to itself to detect duplicate invoices matching on both attributes.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_009: {
    correctIndices: [0, 3, 4],
    explanation:
      'Open Risk Management Tools > Setup and Administration > Data Migration (Advanced Controls), click Create Import Template, and select "Without Data - Perspectives Only".',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_010: {
    correctIndices: [2, 4, 5],
    explanation:
      'The Manage Issues Related Records panel supports linking Processes, Risks, and Controls (not Test Plans, Assessments, or Perspectives).',
    referenceUrl:
      'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/26a/fafrc/create-or-edit-an-issue.html',
  },
  q_011: {
    correctIndices: [1],
    explanation:
      'Oracle supports multiple test plans per control (one per assessment activity type), so add a separate Audit Test plan while keeping the Design Review plan.',
    variantNote: 'Note: Q011 explanation in raw dump contained a typo on option C, while Original Answer is B.',
    referenceUrl:
      'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/26c/fafrc/create-or-edit-a-test-plan.html',
  },
  q_012: {
    correctIndices: [2],
    explanation:
      'A scheduled assessment captures whichever test plan version is active at the time of assessment initiation.',
    referenceUrl: 'https://docs.oracle.com/en/cloud/saas/risk-management-and-compliance/',
  },
  q_013: {
    correctIndices: [4],
    explanation:
      'Object-perspective mandatory associations ("Required" = Yes) are configured in perspective management screens.',
    variantNote:
      'Sources split across E (Manage Object Perspectives, Gmail dump), D (Manage Module Perspectives, Important Concepts Report), and A (Create Perspectives, 1Z0-1058 NO.1).',
  },
  q_014: {
    correctIndices: [1],
    explanation:
      'Job Role Perspective Policies are configured inside Risk Management rather than the Fusion Security Console.',
  },
  q_015: {
    correctIndices: [2],
    explanation:
      'When no Risk or Control reviewer/approver roles are assigned to users, submitted objects bypass review/approval and move directly to "Approved".',
    variantNote:
      'Source conflict flagged in Knowledge Gaps: Q016 (legacy 1Z0-1058) recorded A ("Awaiting Approval"), while Q098 / Q071 / Important Concepts record C ("Approved").',
  },
  q_016: {
    correctIndices: [0, 1, 2],
    explanation:
      'Verify custom lookup values exist, all Perspective Item nodes appear on the Perspective Hierarchy tab, and System IDs are populated correctly.',
    variantNote: 'Another dump variant records A, C, E (duplicate worksheet IDs check). Both are valid pre-import checks.',
  },
  q_017: {
    correctIndices: [2, 3, 6, 7],
    explanation:
      'Issue descriptions can be edited when Status is Open (New, Approved, In Edit) or On Hold (In Review).',
    variantNote:
      'Source variants conflict slightly on the 4th choice between D (On Hold; In Review), E (Closed; Final Close), and F (On-Hold; Reported).',
  },
  q_018: {
    correctIndices: [2],
    explanation: 'Add Risk Type LOV codes under the standard GRCM_RISK_TYPE Lookup Type.',
  },
  q_019: {
    correctIndices: [2],
    explanation:
      'Each access control evaluates an independent SoD conflict; each incident is a distinct conflict and must be dispositioned separately.',
  },
  q_020: {
    correctIndices: [1],
    explanation:
      'Approving flagged SoD conflicts without a recorded justification or mitigating control leaves unmonitored, unjustified residual risk.',
  },
  q_021: {
    correctIndices: [0],
    explanation:
      'A Functional Security Policy authorizes performing specific application actions/tasks, while Data Security Policies restrict which records can be accessed.',
  },
  q_022: {
    correctIndices: [2],
    explanation:
      'Grant a view-only duty role and omit the incident management duty role so functional privileges never permit edits or remediation.',
  },
  q_023: {
    correctIndices: [3],
    explanation:
      'AFC Configuration Controls automatically monitor setup changes (such as supplier bank-account modifications) on an ongoing basis.',
  },
  q_024: {
    correctIndices: [1],
    explanation:
      'Access Models only execute exploratory analysis on demand; deploy the model as an Access Control to generate worklist incidents.',
  },
  q_025: {
    correctIndices: [0, 1, 2],
    explanation:
      'Pre-checks evaluate SoD conflicts against existing entitlements, standalone sensitive access points, and AAC SoD/sensitive-access rules (not expense transactions or FRC issues).',
  },
  q_026: {
    correctIndices: [3],
    explanation: 'Fusion job and data roles are provisioned to users through the Fusion Security Console.',
  },
  q_027: {
    correctIndices: [1],
    explanation:
      'An Access Control is a deployed Access Model that runs on a schedule to identify conflicts and generate trackable incidents.',
  },
  q_028: {
    correctIndices: [0],
    explanation:
      'Advanced Access Controls (AAC) supplies the SoD and sensitive-access policies used by Advanced Access Request pre-checks.',
  },
  q_029: {
    correctIndices: [1, 2, 3],
    explanation:
      'Go to Monitor Jobs -> click the message link -> click Export File -> open with an XML editor such as Excel.',
  },
  q_030: {
    correctIndices: [1, 2, 5],
    explanation:
      'Design Review, Certify, and Assess Risk are standard FRC assessment activity types.',
    variantNote: 'One older dump variant listed D, E, F.',
  },
  q_031: {
    correctIndices: [0, 3, 4],
    explanation:
      'Configure Module Objects lets you show/hide results, events, consequences, and treatments, edit question/guidance text, and view assessment response details.',
  },
  q_032: {
    correctIndices: [1, 3, 4],
    explanation:
      'Best-practice FRC implementation promotes rapid go-live, maximizes ROI while minimizing risk, and drives adoption with lower ongoing operating cost.',
  },
  q_033: {
    correctIndices: [1],
    explanation: 'Custom LOV values for Control Method use the Lookup Meaning of the new lookup entry.',
  },
  q_034: {
    correctIndices: [3],
    explanation:
      'Create two Entitlements with the respective access points -> build an Access Model from those entitlements -> deploy an Access Control selecting that model.',
  },
  q_035: {
    correctIndices: [2],
    explanation:
      'Use an Inclusive function filter with an "In" condition for taxi, car, mileage.',
    variantNote:
      'Source Document 6 Q046 duplicated "Person" in C/D with D selected; Q276 selected B ("Report Number"). Option C preserves the "Person" + "In" match.',
  },
  q_036: {
    correctIndices: [1, 3],
    explanation:
      'Remove Advanced Control System Administrator and Application Data Source Manager from the copied Application Access Auditor role to strip configuration privileges while retaining schedule monitoring.',
    variantNote: 'One variant lists B, E (Access Model Manager).',
  },
  q_037: {
    correctIndices: [2, 4],
    explanation:
      'Group by Taxpayer ID where count > 1 AND require Taxpayer ID is not blank so blank Taxpayer IDs do not match.',
  },
  q_038: {
    correctIndices: [0, 1],
    explanation:
      'AAC automatically sets an incident to "Closed" when resolved in Fusion Cloud or via a Global Condition and a subsequent control run detects no conflict.',
  },
  q_039: {
    correctIndices: [2],
    explanation:
      'Running Synchronize Transaction executes one job covering both objects for transactions dated AFTER the Transaction Created As of Date.',
  },
  q_040: {
    correctIndices: [2, 3],
    explanation:
      'Configure users who will perform review and approval plus roles for control managers to establish two-level approval post-import.',
    variantNote: 'Another dump variant listed A, D.',
  },
  q_041: {
    correctIndices: [1, 3, 4],
    explanation:
      'To target only two specific controls, run impromptu assessments for each, initiate one planned assessment including both, or initiate two individual planned assessments.',
  },
  q_042: {
    correctIndices: [4],
    explanation:
      'When a conflict re-occurs for a previously Closed incident, AAC automatically re-opens the existing incident and changes its status to "Assigned".',
  },
  q_043: {
    correctIndices: [2],
    explanation:
      'Without configured issue validators, reviewers, or approvers, submitting an issue puts its State in "Reported".',
  },
  q_044: {
    correctIndices: [2, 4],
    explanation:
      'Controls can be added and linked to existing imported risks either via the Data Migration tool or manually in FRC.',
  },
  q_045: {
    correctIndices: [2],
    explanation:
      'Once submitted, an assessor asks the reviewer to reject the assessment, then attaches the missing evidence document and resubmits.',
  },
  q_046: {
    correctIndices: [1, 3],
    explanation:
      'Combine a Function filter summing Payment Amount > 100,000 grouped by Supplier ID with a Standard filter Organization ID = BU5 with "Exclude" checked.',
  },
  q_047: {
    correctIndices: [2],
    explanation:
      'Build a Transaction Model when you only need temporary exploratory results (Controls are for scheduled continuous monitoring).',
  },
  q_048: {
    correctIndices: [0],
    explanation:
      'Create an Imported business object from the file, pair it with Payment, and filter where Remit to Supplier Name is similar to Company Name by 95%.',
  },
  q_049: {
    correctIndices: [3],
    explanation:
      'Combine Seeded Risk Manager Composite, Control Manager Composite, and Issue Manager Composite to manage risks, controls, and related issues.',
  },
  q_050: {
    correctIndices: [0, 2, 5],
    explanation: 'Creating an impromptu assessment requires Name, Due Date, and Activity.',
  },
  q_051: {
    correctIndices: [2, 3, 4],
    explanation:
      'Similar, Average Function, and Between (date attribute) conditions append derived extra columns to transaction incident results.',
  },
  q_052: {
    correctIndices: [1, 3, 4],
    explanation:
      'Run one cycle with business owners, identify everyday/admin users, and plan a simple initial scope before expanding.',
    variantNote: 'An alternate source variant recorded A, C, E.',
  },
  q_053: {
    correctIndices: [1],
    explanation: 'Pairwise comparisons between two entitlements with 4 unique access points each = 4 × 4 = 16.',
  },
  q_054: {
    correctIndices: [2],
    explanation:
      'When controls and risks are imported via Data Migration without any assigned Reviewer or Approver roles, the imported controls are placed in the "Approved" state.',
  },
  q_055: {
    correctIndices: [0],
    explanation: 'Planned assessments follow the sequence: Assessment Template -> Assessment Plan -> Initiate Assessment.',
  },
  q_056: {
    correctIndices: [1],
    explanation: 'Issues can be created across any FRC assessment type (as well as directly from Manage Issues or object pages).',
  },
  q_057: {
    correctIndices: [0, 3],
    explanation:
      'FRC supports reviewing/approving control descriptions and reviewing control assessment results and effectiveness issues (transaction/ERP live monitoring is AFC/OTBI).',
  },
  q_058: {
    correctIndices: [0],
    explanation: 'Associate a control to a risk on the Related Controls tab of the Risk definition.',
  },
  q_059: {
    correctIndices: [0],
    explanation:
      'Separate security from reporting using two hierarchies: Region for Data Security (NA/EMEA) and Business Process for weekly CRO reporting.',
  },
  q_060: {
    correctIndices: [1],
    explanation:
      'The Assessment Manager can directly modify the participant list in the final step of initiating an assessment.',
  },
  q_061: {
    correctIndices: [0],
    explanation: 'Once conflicting Fusion access is removed, set the AAC incident status to "Resolved".',
  },
  q_062: {
    correctIndices: [2],
    explanation:
      'After provisioning superuser roles, Risk Management synchronization jobs must run before superuser privileges take effect.',
  },
  q_063: {
    correctIndices: [0, 2],
    explanation:
      'Establish who maintains security & reporting perspectives post-go-live and whether perspective updates require review/approval.',
  },
  q_064: {
    correctIndices: [1],
    explanation:
      'Enable risk treatment plans under Configure Module Objects > Edit Risk Object Configuration > Treatment = Show.',
  },
  q_065: {
    correctIndices: [1],
    explanation:
      'Imported controls will not surface if they have not been related to any Risk objects (also verify data security policies).',
  },
  q_066: {
    correctIndices: [2],
    explanation: 'FRC key stakeholders are executives certifying internal controls for SOX or regulatory mandates.',
  },
  q_067: {
    correctIndices: [2],
    explanation: 'Use the Pareto pattern filter (80/20 rule) to isolate controls driving 80% of all incidents.',
  },
  q_068: {
    correctIndices: [0, 2],
    explanation: 'Duty Roles receive Functional Security Policies and Data Security Policies (not Job or Abstract roles).',
  },
  q_069: {
    correctIndices: [0, 3],
    explanation:
      'Remove Control Certification Assessor Composite to stop assessment notifications, and include all child nodes under EMEA in the Data Security Policy.',
  },
  q_070: {
    correctIndices: [1],
    explanation:
      'Pairwise SoD requirements must be built as separate models and controls: one for Create Supplier & Create Invoice, and one for Create Invoice & Create Payment.',
  },
  q_071: {
    correctIndices: [3],
    explanation:
      'Risks skip review/approval workflows when no user holds a job role containing Risk Reviewer Composite or Risk Approver Composite.',
  },
  q_072: {
    correctIndices: [0, 1],
    explanation:
      'Exclude an operating unit either in the model\'s condition filter or via Create Access Global Condition by selecting the operating unit and checking Exclude.',
  },
  q_073: {
    correctIndices: [2],
    explanation:
      'Within an operational assessment on a control, Prior Results displays only prior operational assessment results for that specific control.',
  },
  q_074: {
    correctIndices: [0, 1, 3],
    explanation:
      'To import organization-secured controls, populate Perspective Items, Controls, and Perspective-Control worksheets.',
  },
  q_075: {
    correctIndices: [2, 4, 5],
    explanation:
      'Make the Department perspective Required=Yes on Results, grant investigators manage data roles (and others view-only), and set Result Investigator to "All Eligible Users".',
    variantNote: 'One variant lists B, D, F.',
  },
  q_076: {
    correctIndices: [3],
    explanation:
      'Match Payables Invoice "Invoice Date" similar to Credit Card "Transaction Date" within +/- 10 days to capture posting-lag duplicates.',
  },
  q_077: {
    correctIndices: [0],
    explanation:
      'For an invalid issue in Open / Reported state, highlight it on the Manage Issues page and click Close.',
  },
  q_078: {
    correctIndices: [3],
    explanation:
      'When roles, perspective access, and incidents are all verified, missing worklist items mean the Worklist assignment excludes the Business Owner.',
  },
  q_079: {
    correctIndices: [3],
    explanation:
      'Surveys/questionnaires, stakeholder interviews, and documentation reviews are all valid requirement-discovery techniques.',
  },
  q_080: {
    correctIndices: [1],
    explanation:
      'Assessing organizational culture includes understanding the organization\'s level of risk tolerance.',
  },
  q_081: {
    correctIndices: [3],
    explanation: 'Oracle Risk Management Cloud requires .xml files for Risk-Control data migration imports.',
  },
  q_082: {
    correctIndices: [1],
    explanation: 'The User Violations Report displays user access violations in Advanced Access Controls.',
  },
  q_083: {
    correctIndices: [1],
    explanation: 'Navigate to the Advanced Controls Reports tab to schedule AAC reports.',
  },
  q_084: {
    correctIndices: [1, 3],
    explanation:
      'Highlight "Access Violations by User", click Run Now, then click Save Report Parameters to store reusable schedule settings.',
  },
  q_085: {
    correctIndices: [2],
    explanation: 'Advanced Access Controls (AAC) enforces Segregation of Duties (SoD) and monitors sensitive access.',
  },
  q_086: {
    correctIndices: [3],
    explanation:
      'When Control Reviewer and Control Approver roles are assigned, submitting a new control routes it to the "In Review" state.',
  },
  q_087: {
    correctIndices: [1],
    explanation: 'In Advanced Access Controls, an Entitlement is a grouped set of Access Points.',
  },
  q_088: {
    correctIndices: [2],
    explanation:
      'In the Related Objects section on the Risk Definition page, you can relate only control objects.',
  },
  q_089: {
    correctIndices: [0, 2, 3],
    explanation:
      'Identify the assessment types per cycle, determine whether assessments are planned or impromptu, and determine the main objectives of deploying the control.',
    variantNote:
      'Variant Q269 selects E ("Determine whether assessments templates, plans, and completed assessments need to go through a review and approve workflow") in place of D.',
  },
};

export function getServerQuestionPool(): QuestionItem[] {
  return RMC_QUESTIONS;
}
