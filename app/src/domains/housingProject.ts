import { randomUUID } from 'node:crypto';

import { ensureActivityWithPrimaryContact } from './activity.ts';
import { buildProjectIntakePermits } from './permit.ts';
import { jsonToPrismaInputJson } from '#src/db/utils/utils';
import { getCurrentUsername } from '#src/utils/index';
import { BasicResponse, Initiative } from '#src/utils/enums/application';
import { NumResidentialUnits } from '#src/utils/enums/housing';
import { ApplicationStatus, SubmissionType } from '#src/utils/enums/projectCommon';

import type { Repositories } from '#src/db/unitOfWork';
import type { CurrentContext, HousingProjectCreateInput, SubmitHousingProjectDraftInput } from '#types';

export type HousingPriorityInput = Pick<
  HousingProjectCreateInput,
  | 'singleFamilyUnits'
  | 'multiFamilyUnits'
  | 'otherUnits'
  | 'hasRentalUnits'
  | 'financiallySupportedBc'
  | 'financiallySupportedIndigenous'
  | 'queuePriority'
>;

/**
 * Assigns a priority level to a housing project based on given criteria
 * Criteria defined below
 * @param housingProject Housing data
 */
export const assignPriority = (housingProject: HousingPriorityInput) => {
  const matchesPriorityOneCriteria = // Priority 1 Criteria:
    // 1. More than 50 units (any)
    housingProject.singleFamilyUnits === NumResidentialUnits.GREATER_THAN_FIVE_HUNDRED ||
    housingProject.singleFamilyUnits === NumResidentialUnits.FIFTY_TO_FIVE_HUNDRED ||
    housingProject.multiFamilyUnits === NumResidentialUnits.GREATER_THAN_FIVE_HUNDRED ||
    housingProject.multiFamilyUnits === NumResidentialUnits.FIFTY_TO_FIVE_HUNDRED ||
    housingProject.otherUnits === NumResidentialUnits.GREATER_THAN_FIVE_HUNDRED ||
    housingProject.otherUnits === NumResidentialUnits.FIFTY_TO_FIVE_HUNDRED ||
    // 2. Supports Rental Units
    housingProject.hasRentalUnits === 'Yes' ||
    // 3. Social Housing
    housingProject.financiallySupportedBc === 'Yes' ||
    // 4. Indigenous Led
    housingProject.financiallySupportedIndigenous === 'Yes';

  const matchesPriorityTwoCriteria = // Priority 2 Criteria:
    // 1. Single Family >= 10 Units
    housingProject.singleFamilyUnits === NumResidentialUnits.TEN_TO_FOURTY_NINE ||
    // 2. Has 1 or more MultiFamily Units
    housingProject.multiFamilyUnits === NumResidentialUnits.TEN_TO_FOURTY_NINE ||
    housingProject.multiFamilyUnits === NumResidentialUnits.ONE_TO_NINE ||
    // 3. Has 1 or more Other Units
    housingProject.otherUnits === NumResidentialUnits.TEN_TO_FOURTY_NINE ||
    housingProject.otherUnits === NumResidentialUnits.ONE_TO_NINE;

  if (matchesPriorityOneCriteria) {
    housingProject.queuePriority = 1;
  } else if (matchesPriorityTwoCriteria) {
    housingProject.queuePriority = 2;
  } else {
    // Prioriy 3 Criteria:
    housingProject.queuePriority = 3; // Everything Else
  }
};

/**
 * Builds a blank housing project shell (POST / always sends an empty body - the frontend
 * fills fields in afterward via patch, or via submitHousingProjectData for a full intake).
 * @param repositories - The required repositories
 * @param currentContext - The current context of the request
 * @returns A new, mostly-empty project
 */
export const createHousingProjectData = async (
  repositories: Pick<Repositories, 'activity' | 'activityContact' | 'contact' | 'initiative'>,
  currentContext: CurrentContext
) => {
  const activityId = await ensureActivityWithPrimaryContact(repositories, Initiative.HOUSING, currentContext);

  const submittedBy = getCurrentUsername(currentContext);
  if (!submittedBy) throw new Error('Failed to determine submittedBy');

  const housingProject = {
    housingProjectId: randomUUID(),
    activityId,
    submittedAt: new Date(),
    submittedBy,
    applicationStatus: ApplicationStatus.NEW,
    submissionType: SubmissionType.GUIDANCE,
    queuePriority: null
  } satisfies HousingProjectCreateInput;

  assignPriority(housingProject);

  return housingProject;
};

/**
 * Transforms a full intake submission to match DB schema
 * @param repositories - The required repositories
 * @param data - Intake data
 * @param currentContext - The current context of the request
 * @returns Transformed project and permit data
 */
export const generateHousingProjectData = async (
  repositories: Pick<Repositories, 'activity' | 'activityContact' | 'contact' | 'initiative'>,
  data: SubmitHousingProjectDraftInput,
  currentContext: CurrentContext
) => {
  // Create activity and link contact if required (a draft may already have one)
  const activityId = await ensureActivityWithPrimaryContact(
    repositories,
    Initiative.HOUSING,
    currentContext,
    data.activityId
  );

  const submittedBy = getCurrentUsername(currentContext);
  if (!submittedBy) throw new Error('Failed to determine submittedBy');

  const basic = {
    // The intake no longer asks; navigators record consent on the project if they reach out
    consentToFeedback: false,
    projectApplicantType: data.basic.projectApplicantType,
    companyIdRegistered: data.basic.registeredId ?? null,
    companyNameRegistered: data.basic.registeredName ?? null,
    projectName: data.basic.projectName,
    projectDescription: data.basic.projectDescription
  };

  const housing = {
    singleFamilyUnits: data.housing.singleFamilyUnits ?? null,
    multiFamilyUnits: data.housing.multiFamilyUnits ?? null,
    otherUnitsDescription: data.housing.otherUnitsDescription ?? null,
    otherUnits: data.housing.otherUnits ?? null,
    hasRentalUnits: data.housing.hasRentalUnits,
    financiallySupportedBc: data.housing.financiallySupportedBc,
    financiallySupportedIndigenous: data.housing.financiallySupportedIndigenous,
    financiallySupportedNonProfit: data.housing.financiallySupportedNonProfit,
    financiallySupportedHousingCoop: data.housing.financiallySupportedHousingCoop,
    rentalUnits: data.housing.rentalUnits ?? null,
    indigenousDescription: data.housing.indigenousDescription ?? null,
    nonProfitDescription: data.housing.nonProfitDescription ?? null,
    housingCoopDescription: data.housing.housingCoopDescription ?? null
  };

  const location = {
    naturalDisaster: (data.location.naturalDisaster as BasicResponse) === BasicResponse.YES,
    projectLocation: data.location.projectLocation,
    projectLocationDescription: data.location.projectLocationDescription ?? null,
    geomarkUrl: data.location.geomarkUrl ?? null,
    geoJson: jsonToPrismaInputJson(data.location.geoJson),
    locationPids: data.location.ltsaPidLookup ?? null,
    latitude: data.location.latitude ?? null,
    longitude: data.location.longitude ?? null,
    locality: data.location.locality ?? null,
    province: data.location.province ?? null,
    streetAddress: data.location.streetAddress ?? null
  };

  // Put new housing project together
  const housingProjectData = {
    housingProject: {
      ...basic,
      ...housing,
      ...location,
      hasAppliedProvincialPermits: data.permits.hasAppliedProvincialPermits,
      housingProjectId: randomUUID(),
      activityId: activityId,
      submittedAt: new Date(),
      submittedBy,
      applicationStatus: ApplicationStatus.NEW,
      submissionType: SubmissionType.GUIDANCE,
      astUpdated: false,
      queuePriority: null,
      financiallySupported: [
        data.housing.financiallySupportedBc,
        data.housing.financiallySupportedIndigenous,
        data.housing.financiallySupportedNonProfit,
        data.housing.financiallySupportedHousingCoop
      ].includes(BasicResponse.YES)
    } satisfies HousingProjectCreateInput,
    ...buildProjectIntakePermits(activityId, data.permits)
  };

  assignPriority(housingProjectData.housingProject);

  return housingProjectData;
};
