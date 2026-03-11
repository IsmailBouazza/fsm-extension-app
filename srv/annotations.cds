// ============================================================================
// Annotations – @title (OData labels) and @readonly (server-side protection)
// Fiori Elements annotations (UI, Common.ValueList, Capabilities) removed –
// this is a UI5 Freestyle app with custom MDC delegates.
// ============================================================================

using FieldServiceManagementService as service from './service';

// --- Tours ---
annotate service.Tours with {
    name                  @title: '{i18n>name}';
    region                @title: '{i18n>region}';
    responsible_person    @title: '{i18n>responsible_person}';
    remarks               @title: '{i18n>remarks}';
    sync_period_days      @title: '{i18n>sync_period_days}';
    last_sync_status      @title: '{i18n>last_sync_status}';
    last_sync_at          @title: '{i18n>last_sync_at}'         @readonly;
    creator               @title: '{i18n>creator}';
    created_at            @title: '{i18n>created_at}'           @readonly;
    modified_at           @title: '{i18n>modified_at}'          @readonly;
    modified_by           @title: '{i18n>modified_by}'          @readonly;
};

// --- Tour Versions ---
annotate service.TourVersions with {
    assigned_person          @title: '{i18n>assigned_person}';
    substitute_person        @title: '{i18n>substitute_person}';
    valid_from               @title: '{i18n>valid_from}';
    valid_to                 @title: '{i18n>valid_to}';
    recurrence_week_interval @title: '{i18n>recurrence_week_interval}';
    remarks                  @title: '{i18n>remarks}';
    created_at               @title: '{i18n>created_at}'        @readonly;
    modified_at              @title: '{i18n>modified_at}'       @readonly;
    modified_by              @title: '{i18n>modified_by}'       @readonly;
};

// --- Activity Templates (Stops) ---
annotate service.ActivityTemplates with {
    name              @title: '{i18n>name}';
    description       @title: '{i18n>description}';
    activity_code     @title: '{i18n>activity_code}';
    subject           @title: '{i18n>subject}';
    priority          @title: '{i18n>priority}';
    business_partner  @title: '{i18n>business_partner}';
    day_of_week       @title: '{i18n>day_of_week}';
    start_time        @title: '{i18n>start_time}';
    end_time          @title: '{i18n>end_time}';
    service_product   @title: '{i18n>ServiceProduct}';
    created_at        @title: '{i18n>created_at}'              @readonly;
    modified_at       @title: '{i18n>modified_at}'             @readonly;
    modified_by       @title: '{i18n>modified_by}'             @readonly;
};

// --- Activity Equipment ---
annotate service.ActivityEquipments with {
    equipment @title: '{i18n>Equipment}';
};

// --- Persons ---
annotate service.Persons with {
    ID           @title: '{i18n>PersonalNr}';
    permissions  @title: '{i18n>permissions}';
    group        @title: '{i18n>group}';
    first_name   @title: '{i18n>firstName}';
    last_name    @title: '{i18n>lastName}';
    email        @title: '{i18n>email}';
    phone        @title: '{i18n>phone}';
    status       @title: '{i18n>status}';
    created_at   @title: '{i18n>created_at}'                   @readonly;
    modified_at  @title: '{i18n>modified_at}'                  @readonly;
    modified_by  @title: '{i18n>modified_by}'                  @readonly;
};

// --- Business Partners ---
annotate service.BusinessPartners with {
    ID           @title: '{i18n>PartnerNr}';
    name         @title: '{i18n>name}';
    address      @title: '{i18n>address}';
    city         @title: '{i18n>city}';
    postal_code  @title: '{i18n>postalCode}';
    country      @title: '{i18n>country}';
    latitude     @title: '{i18n>latitude}';
    longitude    @title: '{i18n>longitude}';
    status       @title: '{i18n>status}';
    created_at   @title: '{i18n>created_at}'                   @readonly;
    modified_at  @title: '{i18n>modified_at}'                  @readonly;
    modified_by  @title: '{i18n>modified_by}'                  @readonly;
};

// --- Regions ---
annotate service.Regions with {
    code        @title: '{i18n>regionCode}';
    name        @title: '{i18n>regionName}';
    description @title: '{i18n>regionDescription}';
};

// --- Tags ---
annotate service.Tags with {
    name        @title: '{i18n>tagName}';
    description @title: '{i18n>tagDescription}';
};

// --- Sync Logs ---
annotate service.SyncLogs with {
    status      @title: '{i18n>status}';
    message     @title: '{i18n>sync_message}';
    started_at  @title: '{i18n>sync_started_at}';
    finished_at @title: '{i18n>sync_finished_at}';
    created_at  @title: '{i18n>created_at}'                    @readonly;
};

// --- Schedules ---
annotate service.Schedules with {
    tour         @title: '{i18n>Tour}';
    tour_version @title: '{i18n>TourVersion}';
    tour_stop    @title: '{i18n>ActivityTemplate}';
    instance     @title: '{i18n>scheduleInstance}';
    date         @title: '{i18n>scheduleDate}';
    start_time   @title: '{i18n>start_time}';
    end_time     @title: '{i18n>end_time}';
    fsm_tour     @title: '{i18n>scheduleFsmTour}';
    fsm_call     @title: '{i18n>scheduleFsmCall}';
    fsm_activity @title: '{i18n>scheduleFsmActivity}';
    created_at   @title: '{i18n>created_at}'                   @readonly;
    modified_at  @title: '{i18n>modified_at}'                  @readonly;
};

// --- Change Tracking (server-side) ---
using from './change-tracking';
