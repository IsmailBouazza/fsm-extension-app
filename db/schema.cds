namespace fsm;

// ============================================================================
// Status Types
// ============================================================================

type PersonStatus  : String enum {
    active;
    inactive;
    on_leave;
    deleted;
}

type GenericStatus : String enum {
    active;
    inactive;
    deleted;
}


type SyncStatus    : String enum {
    success;
    error;
    running;
    pending;
}

type Priority      : String enum {
    LOW;
    MEDIUM;
    HIGH;
}

// ============================================================================
// Main Entities
// ============================================================================

entity Person {
    key ID                     : UUID;
        permissions            : String;
        group                  : String;
        first_name             : String(100);
        last_name              : String(100);
        email                  : String(100);
        phone                  : String(50);
        status                 : PersonStatus default 'active';
        created_at             : Timestamp;
        modified_at            : Timestamp;
        modified_by            : Association to Person;
        deleted_at             : Timestamp;

        // Relationships
        created_tours          : Association to many Tour
                                     on created_tours.creator = $self;
        responsible_tours      : Association to many Tour
                                     on responsible_tours.responsible_person = $self;
        created_tour_versions  : Association to many Tour_versions
                                     on created_tour_versions.creator = $self;
        assigned_tour_versions : Association to many Tour_versions
                                     on assigned_tour_versions.assigned_person = $self;
}

entity Business_Partner {
    key ID                 : UUID;
        name               : String(200) not null;
        address            : String(500);
        city               : String(100);
        postal_code        : String(20);
        country            : String(100);
        latitude           : Decimal(10, 8);
        longitude          : Decimal(11, 8);
        status             : GenericStatus default 'active';
        created_at         : Timestamp;
        modified_at        : Timestamp;
        modified_by        : Association to Person;
        deleted_at         : Timestamp;
        creator            : Association to Person;

        // Relationships
        activity_templates : Association to many Activity_Template
                                 on activity_templates.business_partner = $self;
}

entity Activity_Template {
    key ID               : UUID;
        tour_version     : Association to Tour_versions not null;
        name             : String(200);
        description      : String(1000);
        activity_code    : String(50);
        subject          : String(500);
        priority         : Priority default 'MEDIUM';
        business_partner : Association to Business_Partner not null;
        service_product  : Association to Service_Product;
        day_of_week      : Integer not null; // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat, 7=Sun
        start_time       : Time;
        end_time         : Time;
        created_at       : Timestamp;
        modified_at      : Timestamp;
        modified_by      : Association to Person;
        deleted_at       : Timestamp;
        creator          : Association to Person;

        // N:M relationships
        equipments       : Composition of many Activity_Equipment
                               on equipments.activity = $self;
        tags             : Composition of many Activity_Tag
                               on tags.activity = $self;
}

entity Tour {
    key ID                 : UUID;
        name               : String(200) not null;
        region             : Association to Region;
        responsible_person : Association to Person;
        sync_period_days   : Integer default 90; // 90=3M, 180=6M, 360=12M
        last_sync_status   : SyncStatus;
        last_sync_at       : Timestamp;
        remarks            : String(1000);
        created_at         : Timestamp;
        modified_at        : Timestamp;
        modified_by        : Association to Person;
        deleted_at         : Timestamp;
        creator            : Association to Person;

        // Relationships (Composition for Fiori Elements navigation)
        versions           : Composition of many Tour_versions
                                 on versions.tour = $self;
        sync_logs          : Composition of many Sync_Log
                                 on sync_logs.tour = $self;

        // View-based association for active version data
        active_info        : Association to Tour_Active_Info
                                 on active_info.tour_ID = $self.ID;
}

entity Sync_Log {
    key ID          : UUID;
        tour        : Association to Tour not null;
        status      : SyncStatus default 'pending';
        message     : String(2000);
        started_at  : Timestamp;
        finished_at : Timestamp;
        created_at  : Timestamp;
}

entity Tour_versions {
    key ID                       : UUID;
        tour                     : Association to Tour not null;
        assigned_person          : Association to Person;
        substitute_person        : Association to Person;
        recurrence_week_interval : Integer default 1; // every x weeks
        valid_from               : Date; // if null: active from beginning
        valid_to                 : Date;
        remarks                  : String(1000);
        created_at               : Timestamp;
        modified_at              : Timestamp;
        modified_by              : Association to Person;
        deleted_at               : Timestamp;
        creator                  : Association to Person;

        // Relationships (Composition for Fiori Elements navigation)
        activities               : Composition of many Activity_Template
                                       on activities.tour_version = $self;
}

// ============================================================================
// Equipment & Service Product (Master Data)
// ============================================================================

entity Equipment {
    key ID          : UUID;
        name        : String(200) not null;
        description : String(500);
        status      : GenericStatus default 'active';
        created_at  : Timestamp;
        modified_at : Timestamp;
        modified_by : Association to Person;
        deleted_at  : Timestamp;
}

entity Service_Product {
    key ID          : UUID;
        name        : String(300) not null;
        description : String(500);
        status      : GenericStatus default 'active';
        created_at  : Timestamp;
        modified_at : Timestamp;
        modified_by : Association to Person;
        deleted_at  : Timestamp;
}

// ============================================================================
// N:M Junction Tables for Activity_Template
// ============================================================================

entity Activity_Equipment {
    key ID        : UUID;
        activity  : Association to Activity_Template not null;
        equipment : Association to Equipment not null;
}

entity Activity_Tag {
    key ID       : UUID;
        activity : Association to Activity_Template not null;
        tag      : Association to Tag not null;
}

// ============================================================================
// Schedule – planned uploads (internal schedule table)
// ============================================================================

entity Schedule {
    key ID           : UUID;
        tour         : Association to Tour not null;
        tour_version : Association to Tour_versions not null;
        tour_stop    : Association to Activity_Template not null;
        instance     : Integer not null; // 1, 2, 3, 4 … (week instance)
        date         : Date not null;
        start_time   : Time;
        end_time     : Time;
        fsm_tour     : String(100); // FSM Tour reference
        fsm_call     : String(100); // FSM Call reference
        fsm_activity : String(100); // FSM Activity reference
        created_at   : Timestamp;
        modified_at  : Timestamp;
}

// ============================================================================
// Region – Regions for Tours
// ============================================================================

entity Region {
    key ID          : UUID;
        code        : String(255) not null;
        name        : String(255) not null;
        description : String(255);

        // Relationships
        tours       : Association to many Tour
                          on tours.region = $self;
}

// ============================================================================
// Tag – Qualifications / Skills
// ============================================================================

entity Tag {
    key ID          : UUID;
        name        : String(512) not null;
        description : String;

        // Relationships
        activities  : Association to many Activity_Tag
                          on activities.tag = $self;
}

// ============================================================================
// View: Active tour version (currently valid per tour)
// ============================================================================

entity Tour_Active_Info as
    select from Tour_versions {
        key ID,
            tour.ID                                                        as tour_ID             : UUID,
            valid_from                                                     as active_valid_from,
            valid_to                                                       as active_valid_to,
            remarks                                                        as active_remarks,
            recurrence_week_interval                                       as active_interval,
            assigned_person.ID                                             as active_inspector_ID : UUID,
            assigned_person.first_name || ' ' || assigned_person.last_name as active_inspector    : String(201),
            count(activities.ID)                                           as active_stop_count   : Integer
    }
    where
               deleted_at is null
        and (
               valid_from is null
            or valid_from <= $now
        )
        and (
               valid_to   is null
            or valid_to   >= $now
        )
    group by
        ID,
        tour.ID,
        valid_from,
        valid_to,
        remarks,
        recurrence_week_interval,
        assigned_person.ID,
        assigned_person.first_name,
        assigned_person.last_name;
