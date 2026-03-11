using fsm from '../db/schema';

using sap.changelog as changelog from '@cap-js/change-tracking';

service FieldServiceManagementService @(
    path    : '/odata/v4/fsm',
    requires: 'authenticated-user'
) {

    // ============================================================================
    // Person Management
    // ============================================================================

    @odata.draft.enabled
    entity Persons            as projection on fsm.Person;

    // ============================================================================
    // Business Partner Management
    // ============================================================================

    @odata.draft.enabled
    entity BusinessPartners   as projection on fsm.Business_Partner;

    entity ActivityTemplates  as
        projection on fsm.Activity_Template {
            *,
            null as priority_text : String @Core.Computed
        };

    // ============================================================================
    // Equipment & Service Product Management
    // ============================================================================

    @odata.draft.enabled
    entity Equipments         as projection on fsm.Equipment;

    @odata.draft.enabled
    entity ServiceProducts    as projection on fsm.Service_Product;

    entity ActivityEquipments as projection on fsm.Activity_Equipment;

    entity ActivityTags       as projection on fsm.Activity_Tag;

    @odata.draft.enabled
    entity Tags               as projection on fsm.Tag;

    // ============================================================================
    // Tour Management
    // ============================================================================

    @odata.draft.enabled
    entity Tours              as
        projection on fsm.Tour {
            *,
            active_info.active_valid_from,
            active_info.active_valid_to,
            active_info.active_remarks,
            active_info.active_interval,
            active_info.active_inspector_ID,
            active_info.active_inspector,
            active_info.active_stop_count,
            null as sync_period_text      : String @Core.Computed,
            null as last_sync_status_text : String @Core.Computed
        };

    @odata.draft.enabled
    entity Regions            as projection on fsm.Region;

    entity TourVersions       as projection on fsm.Tour_versions
        actions {
            // Copies a tour version including stops
            action copyVersion(validFrom: Date) returns TourVersions;
            // Ends an active version (sets valid_to)
            action endVersion(validTo: Date)    returns TourVersions;
        };

    // ============================================================================
    // Status value lists (code lists for dropdowns)
    // ============================================================================

    @readonly
    entity PersonStatusValues {
        key code : String;
            name : String;
    };

    @readonly
    entity GenericStatusValues {
        key code : String;
            name : String;
    };

    @readonly
    entity SyncPeriodValues {
        key code : Integer;
            name : String;
    };

    @readonly
    entity SyncStatusValues {
        key code : String;
            name : String;
    };

    @readonly
    entity PriorityValues {
        key code : String;
            name : String;
    };

    // ============================================================================
    // Sync Log
    // ============================================================================

    @readonly
    entity SyncLogs           as projection on fsm.Sync_Log;

    // ============================================================================
    // Schedule – interne Plantabelle
    // ============================================================================

    @readonly
    entity Schedules          as projection on fsm.Schedule;

    // ============================================================================
    // Change Tracking – eigener Read-View
    // ============================================================================

    @readonly
    entity ChangeView         as projection on changelog.ChangeView;

    // ============================================================================
    // Custom Actions and Functions
    // ============================================================================

    // Daily sync endpoint (called by scheduler)
    action   syncTours(tourID: UUID, periodDays: Integer)                     returns String;

    // Save version with all activities (transactional batch)
    action   saveVersionWithActivities(payload: LargeString)                  returns TourVersions;

    // Copy entire tour (only current version)
    action   copyTour(sourceTourID: UUID)                                     returns Tours;

    // Assign a person to a tour version
    action   assignPersonToTour(tourVersionID: UUID, personID: UUID)          returns String;

    // Get all active tours
    function getActiveTours()                                                 returns array of Tours;

    // Get all activities for a specific tour version
    function getActivitiesForTourVersion(tourVersionID: UUID)                 returns array of ActivityTemplates;

    // Calendar preview: returns expanded appointments for a tour
    type CalendarEntry {
        startDate   : DateTime;
        endDate     : DateTime;
        title       : String;
        text        : String;
        description : String;
        type        : String;
    };

    type CalendarLegendEntry {
        name : String;
        type : String;
    };

    type CalendarResult {
        appointments : array of CalendarEntry;
        legend       : array of CalendarLegendEntry;
        startDate    : Date;
    };

    function getCalendarEntries(tourID: UUID, rangeFrom: Date, rangeTo: Date) returns CalendarResult;

    // Substitute a tour assignment
    action   substituteTourAssignment(tourVersionID: UUID,
                                      newPersonID: UUID,
                                      validFrom: Date)                        returns String;
}
