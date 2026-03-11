// ============================================================================
// Change Tracking – @cap-js/change-tracking
// Change tracking for Tours, Tour Versions, and Stops.
// The plugin automatically creates a "Change History" table in Fiori.
// ============================================================================

using FieldServiceManagementService as service from './service';

// --- Tours: Object ID = name, all business fields are tracked ---
annotate service.Tours with @changelog: [name] {
    name               @changelog;
    remarks            @changelog;
    responsible_person  @changelog: [responsible_person.last_name, responsible_person.email];
    sync_period_days   @changelog;
    // Track composition children and show their changes in the tour context
    versions           @changelog: [versions.assigned_person.last_name, versions.assigned_person.email];
};

// --- Tour Versions: Object ID = assigned inspector ---
annotate service.TourVersions with @changelog: [assigned_person.last_name, assigned_person.email] {
    assigned_person @changelog: [assigned_person.last_name, assigned_person.email];
    recurrence_week_interval @changelog;
    valid_from      @changelog;
    remarks         @changelog;
    // Track composition children
    activities      @changelog: [activities.name];
};

// --- Stops: Object ID = name ---
annotate service.ActivityTemplates with @changelog: [name] {
    name                     @changelog;
    description              @changelog;
    business_partner         @changelog: [business_partner.name];
    day_of_week              @changelog;
    start_time               @changelog;
    end_time                 @changelog;
};
