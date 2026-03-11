const cds = require('@sap/cds');

// ============================================================================
// Helper functions
// ============================================================================

function gcd(a, b) {
    a = Math.abs(a); b = Math.abs(b);
    while (b) { [a, b] = [b, a % b]; }
    return a;
}

function recurrenceOverlaps(fromA, intervalA, fromB, intervalB) {
    if (!fromA || !fromB) return true;
    intervalA = intervalA || 1;
    intervalB = intervalB || 1;
    if (intervalA === 1 || intervalB === 1) return true;
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;
    const diffWeeks = Math.round((new Date(fromB) - new Date(fromA)) / msPerWeek);
    return diffWeeks % gcd(intervalA, intervalB) === 0;
}

// ============================================================================
// Bound & Unbound Actions: copyTour, copyVersion, assignPerson, etc.
// ============================================================================

module.exports = function (srv) {

    const { Persons, Tours, TourVersions, ActivityTemplates, Equipments, ServiceProducts, ActivityEquipments, ActivityTags } = cds.entities('FieldServiceManagementService');

    // ------------------------------------------------------------------
    // copyTour – Copy complete tour with new validity dates
    //            Only the currently valid version is copied
    // ------------------------------------------------------------------
    srv.on('copyTour', async (req) => {
        const { sourceTourID } = req.data;
        if (!sourceTourID) {
            return req.error(400, 'MSG_SOURCE_TOUR_REQUIRED');
        }

        // 1) Load source tour
        const sourceTour = await SELECT.one.from(Tours).where({ ID: sourceTourID });
        if (!sourceTour) return req.error(404, 'MSG_SOURCE_TOUR_NOT_FOUND');

        const now = new Date().toISOString();
        const creatorID = '00010000-0000-4000-8000-000000000001';
        const today = new Date().toISOString().split('T')[0];

        // DB-level entities for inserts
        const db = await cds.connect.to('db');
        const { Tour: DBTour, Tour_versions: DBVersions, Activity_Template: DBActivities,
            Activity_Equipment: DBActEquip, Activity_Tag: DBActTag } = db.entities('fsm');

        // 2) Create new tour
        const newTourId = cds.utils.uuid();
        await INSERT.into(DBTour).entries({
            ID: newTourId,
            name: `${sourceTour.name} (Copy)`,
            remarks: sourceTour.remarks,
            created_at: now,
            modified_at: now,
            modified_by_ID: creatorID,
            creator_ID: creatorID
        });

        // 3) Determine currently valid version (valid_from <= today, sorted descending)
        const aVersions = await SELECT.from(TourVersions).where({ tour_ID: sourceTourID });
        aVersions.sort((a, b) => {
            if (!a.valid_from && !b.valid_from) return 0;
            if (!a.valid_from) return 1;
            if (!b.valid_from) return -1;
            return a.valid_from > b.valid_from ? -1 : a.valid_from < b.valid_from ? 1 : 0;
        });
        let winner = null;
        for (const v of aVersions) {
            if (!v.valid_from || v.valid_from <= today) {
                winner = v;
                break;
            }
        }
        if (!winner && aVersions.length > 0) {
            // Fallback: take the last version
            winner = aVersions[aVersions.length - 1];
        }

        // 4) Copy version + stops
        if (winner) {
            const newVersionId = cds.utils.uuid();
            await INSERT.into(DBVersions).entries({
                ID: newVersionId,
                tour_ID: newTourId,
                assigned_person_ID: winner.assigned_person_ID,
                substitute_person_ID: winner.substitute_person_ID,
                recurrence_week_interval: winner.recurrence_week_interval || 1,
                valid_from: null, // active from the beginning
                valid_to: null,
                remarks: winner.remarks,
                created_at: now,
                modified_at: now,
                modified_by_ID: creatorID,
                creator_ID: creatorID
            });

            const sourceActivities = await SELECT.from(ActivityTemplates)
                .where({ tour_version_ID: winner.ID });
            if (sourceActivities.length > 0) {
                const newActivities = sourceActivities.map(act => ({
                    ID: cds.utils.uuid(),
                    _sourceID: act.ID,
                    tour_version_ID: newVersionId,
                    name: act.name,
                    description: act.description,
                    activity_code: act.activity_code,
                    business_partner_ID: act.business_partner_ID,
                    service_product_ID: act.service_product_ID,
                    day_of_week: act.day_of_week,
                    start_time: act.start_time,
                    end_time: act.end_time,
                    created_at: now,
                    modified_at: now,
                    modified_by_ID: creatorID,
                    creator_ID: creatorID
                }));
                const cleanActivities = newActivities.map(({ _sourceID, ...rest }) => rest);
                await INSERT.into(DBActivities).entries(cleanActivities);

                // Copy n:m junction data (equipment + tags)
                for (const na of newActivities) {
                    const srcEquip = await SELECT.from(ActivityEquipments).where({ activity_ID: na._sourceID });
                    if (srcEquip.length > 0) {
                        await INSERT.into(DBActEquip).entries(srcEquip.map(e => ({
                            ID: cds.utils.uuid(), activity_ID: na.ID, equipment_ID: e.equipment_ID
                        })));
                    }
                    const srcTags = await SELECT.from(ActivityTags).where({ activity_ID: na._sourceID });
                    if (srcTags.length > 0) {
                        await INSERT.into(DBActTag).entries(srcTags.map(t => ({
                            ID: cds.utils.uuid(), activity_ID: na.ID, tag_ID: t.tag_ID
                        })));
                    }
                }
            }
        }

        return SELECT.one.from(Tours).where({ ID: newTourId });
    });

    // ------------------------------------------------------------------
    // copyVersion – Copy tour version including stops
    // ------------------------------------------------------------------
    srv.on('copyVersion', 'TourVersions', async (req) => {
        const { validFrom } = req.data;

        // 1) Read source version
        const sourceVersion = await SELECT.one.from(TourVersions)
            .where({ ID: req.params[0].ID });

        if (!sourceVersion) {
            return req.error(404, 'MSG_SOURCE_VERSION_NOT_FOUND');
        }

        // 2) UUID is automatically generated
        const newId = cds.utils.uuid();
        const now = new Date().toISOString();

        // 3) Create new version
        const newVersion = {
            ID: newId,
            tour_ID: sourceVersion.tour_ID,
            assigned_person_ID: sourceVersion.assigned_person_ID,
            substitute_person_ID: sourceVersion.substitute_person_ID,
            recurrence_week_interval: sourceVersion.recurrence_week_interval || 1,
            valid_from: validFrom || sourceVersion.valid_from,
            valid_to: sourceVersion.valid_to,
            remarks: sourceVersion.remarks
                ? `Copy of version: ${sourceVersion.remarks}`
                : `Copy of version`,
            created_at: now,
            modified_at: now,
            modified_by_ID: '00010000-0000-4000-8000-000000000001',
            creator_ID: '00010000-0000-4000-8000-000000000001'
        };

        await INSERT.into(TourVersions).entries(newVersion);

        // 4) Copy stops as well
        const sourceActivities = await SELECT.from(ActivityTemplates)
            .where({ tour_version_ID: sourceVersion.ID });

        if (sourceActivities.length > 0) {
            const newActivities = sourceActivities.map(act => ({
                ID: cds.utils.uuid(),
                _sourceID: act.ID,
                tour_version_ID: newId,
                name: act.name,
                description: act.description,
                activity_code: act.activity_code,
                business_partner_ID: act.business_partner_ID,
                service_product_ID: act.service_product_ID,
                day_of_week: act.day_of_week,
                start_time: act.start_time,
                end_time: act.end_time,
                created_at: now,
                modified_at: now,
                modified_by_ID: '00010000-0000-4000-8000-000000000001',
                creator_ID: '00010000-0000-4000-8000-000000000001'
            }));

            const cleanActivities = newActivities.map(({ _sourceID, ...rest }) => rest);
            await INSERT.into(ActivityTemplates).entries(cleanActivities);

            // Copy n:m junction data (equipment + tags)
            for (const na of newActivities) {
                const srcEquip = await SELECT.from(ActivityEquipments).where({ activity_ID: na._sourceID });
                if (srcEquip.length > 0) {
                    await INSERT.into(ActivityEquipments).entries(srcEquip.map(e => ({
                        ID: cds.utils.uuid(), activity_ID: na.ID, equipment_ID: e.equipment_ID
                    })));
                }
                const srcTags = await SELECT.from(ActivityTags).where({ activity_ID: na._sourceID });
                if (srcTags.length > 0) {
                    await INSERT.into(ActivityTags).entries(srcTags.map(t => ({
                        ID: cds.utils.uuid(), activity_ID: na.ID, tag_ID: t.tag_ID
                    })));
                }
            }
        }

        return SELECT.one.from(TourVersions).where({ ID: newId });
    });

    // ------------------------------------------------------------------
    // endVersion – End an active version (set valid_to)
    // ------------------------------------------------------------------
    srv.on('endVersion', 'TourVersions', async (req) => {
        const { validTo } = req.data;
        const ID = req.params[0].ID;

        if (!validTo) {
            return req.error(400, 'MSG_VALID_TO_REQUIRED');
        }

        const today = new Date().toISOString().split('T')[0];
        if (validTo < today) {
            return req.error(400, 'MSG_VALID_TO_NOT_IN_PAST');
        }

        const version = await SELECT.one.from(TourVersions).where({ ID });
        if (!version) return req.error(404, 'MSG_VERSION_NOT_FOUND');

        const db = await cds.connect.to('db');
        const { Tour_versions: DBVersions } = db.entities('fsm');
        const now = new Date().toISOString();

        await UPDATE(DBVersions)
            .set({
                valid_to: validTo,
                modified_at: now,
                modified_by_ID: '00010000-0000-4000-8000-000000000001'
            })
            .where({ ID });

        return SELECT.one.from(TourVersions).where({ ID });
    });

    // ------------------------------------------------------------------
    // saveVersionWithActivities – Save version + stops transactionally
    // ------------------------------------------------------------------
    srv.on('saveVersionWithActivities', async (req) => {
        const data = JSON.parse(req.data.payload);
        const {
            tourID, sourceVersionID,
            version, activities,
            deletedActivityIds
        } = data;

        const now = new Date().toISOString();
        const creatorID = '00010000-0000-4000-8000-000000000001';

        // ── Validation: time-conflict check across all activities ──
        for (let i = 0; i < activities.length; i++) {
            const a = activities[i];
            if (a.day_of_week != null && (a.day_of_week < 1 || a.day_of_week > 7)) {
                return req.error(400, 'MSG_STOP_DAY_INVALID', null, [a.name]);
            }
            if (a.start_time && a.end_time && a.end_time <= a.start_time) {
                return req.error(400, 'MSG_STOP_END_AFTER_START', null, [a.name]);
            }
            for (let j = i + 1; j < activities.length; j++) {
                const b = activities[j];
                if (a.day_of_week && b.day_of_week && a.day_of_week === b.day_of_week &&
                    a.start_time && a.end_time && b.start_time && b.end_time) {
                    if (a.start_time < b.end_time && a.end_time > b.start_time) {
                        return req.error(400, 'MSG_TIME_CONFLICT', null, [a.name, b.name]);
                    }
                }
            }
        }

        // Use DB-level entities to bypass draft interceptor on composition children
        const db = await cds.connect.to('db');
        const { Tour_versions: DBVersions, Activity_Template: DBActivities,
            Activity_Equipment: DBActEquip, Activity_Tag: DBActTag } = db.entities('fsm');

        // ── Validation: overlapping version date ranges ──
        const existingVersions = await SELECT.from(DBVersions)
            .where({ tour_ID: tourID, deleted_at: null })
            .columns('ID', 'valid_from', 'valid_to', 'assigned_person_ID');

        const today = new Date().toISOString().split('T')[0];
        const newFrom = version.valid_from || null;
        const newTo = version.valid_to || null;

        if (!sourceVersionID) {
            // ── Create mode ──

            // valid_from must be in the future
            if (!newFrom) {
                return req.error(400, 'MSG_VALID_FROM_REQUIRED');
            }
            if (newFrom <= today) {
                return req.error(400, 'MSG_VALID_FROM_FUTURE');
            }
            // valid_to is required and must be after valid_from
            if (!newTo) {
                return req.error(400, 'MSG_VALID_TO_REQUIRED');
            }
            if (newTo <= newFrom) {
                return req.error(400, 'MSG_VALID_TO_AFTER_FROM');
            }
        }

        // Overlap check (for CREATE and UPDATE)
        for (const ev of existingVersions) {
            if (sourceVersionID && ev.ID === sourceVersionID) continue;

            const evFrom = ev.valid_from || null;
            const evTo = ev.valid_to || null;

            const startsBeforeOtherEnds = !newFrom || !evTo || newFrom <= evTo;
            const endsAfterOtherStarts = !newTo || !evFrom || newTo >= evFrom;

            if (startsBeforeOtherEnds && endsAfterOtherStarts) {
                return req.error(400, 'MSG_VERSION_OVERLAP', null, [evFrom || '–', evTo || '–']);
            }
        }

        // ── Validation: Person-Konflikt (Cross-Version/Cross-Tour) ──
        const personId = version.assigned_person_ID;
        const myInterval = Number.parseInt(version.recurrence_week_interval) || 1;

        if (personId) {
            // Load all other versions with the same person
            const otherPersonVersions = await SELECT.from(DBVersions)
                .columns('ID', 'tour_ID', 'valid_from', 'valid_to', 'recurrence_week_interval')
                .where({ assigned_person_ID: personId, deleted_at: null });

            for (const other of otherPersonVersions) {
                // Skip own version
                if (sourceVersionID && other.ID === sourceVersionID) continue;

                // Check validity period overlap
                const otherFrom = other.valid_from || '1900-01-01';
                const otherTo = other.valid_to || '9999-12-31';
                const thisFrom = newFrom || '1900-01-01';
                const thisTo = newTo || '9999-12-31';

                if (!(thisFrom <= otherTo && thisTo >= otherFrom)) continue;

                // Check recurrence pattern
                if (!recurrenceOverlaps(newFrom, myInterval, other.valid_from, other.recurrence_week_interval || 1)) continue;

                // Load activities of the other version and check time conflicts
                const otherActivities = await SELECT.from(DBActivities)
                    .where({ tour_version_ID: other.ID });

                for (const myAct of activities) {
                    if (!myAct.day_of_week || !myAct.start_time || !myAct.end_time) continue;

                    for (const othAct of otherActivities) {
                        if (!othAct.day_of_week || !othAct.start_time || !othAct.end_time) continue;
                        if (Number.parseInt(myAct.day_of_week) !== othAct.day_of_week) continue;

                        if (myAct.start_time < othAct.end_time && myAct.end_time > othAct.start_time) {
                            const otherTour = await SELECT.one.from('fsm.Tour')
                                .columns('name').where({ ID: other.tour_ID });
                            return req.error(400, 'MSG_PERSON_CONFLICT', null,
                                [otherTour?.name || other.tour_ID, othAct.start_time, othAct.end_time]
                            );
                        }
                    }
                }
            }
        }

        if (!sourceVersionID) {
            // ── Create mode (new version from scratch) ──

            const newId = cds.utils.uuid();
            await INSERT.into(DBVersions).entries({
                ID: newId,
                tour_ID: tourID,
                assigned_person_ID: version.assigned_person_ID,
                substitute_person_ID: version.substitute_person_ID,
                recurrence_week_interval: Number.parseInt(version.recurrence_week_interval) || 1,
                valid_from: version.valid_from,
                valid_to: version.valid_to,
                remarks: version.remarks,
                created_at: now, modified_at: now, modified_by_ID: creatorID, creator_ID: creatorID
            });

            for (const a of activities) {
                const actId = cds.utils.uuid();
                await INSERT.into(DBActivities).entries({
                    ID: actId,
                    tour_version_ID: newId,
                    name: a.name, description: a.description,
                    activity_code: a.activity_code,
                    business_partner_ID: a.business_partner_ID,
                    service_product_ID: a.service_product_ID,
                    day_of_week: a.day_of_week,
                    start_time: a.start_time, end_time: a.end_time,
                    created_at: now, modified_at: now, modified_by_ID: creatorID, creator_ID: creatorID
                });
                if (a.equipment_IDs && a.equipment_IDs.length) {
                    for (const eqId of a.equipment_IDs) {
                        await INSERT.into(DBActEquip).entries({ ID: cds.utils.uuid(), activity_ID: actId, equipment_ID: eqId });
                    }
                }
                if (a.tag_IDs && a.tag_IDs.length) {
                    for (const tagId of a.tag_IDs) {
                        await INSERT.into(DBActTag).entries({ ID: cds.utils.uuid(), activity_ID: actId, tag_ID: tagId });
                    }
                }
            }

            return SELECT.one.from(TourVersions).where({ ID: newId });

        } else {
            // ── Override existing version ──

            const current = existingVersions.find(ev => ev.ID === sourceVersionID);
            if (current) {
                const cFrom = current.valid_from || null;
                const cTo = current.valid_to || null;
                const cFromOk = !cFrom || cFrom <= today;
                const cToOk = !cTo || cTo >= today;

                if (cFromOk && cToOk) {
                    // Active version – only valid_to may be changed
                    return req.error(400, 'MSG_ACTIVE_VERSION_READONLY');
                }

                // Version in the past – also not editable
                if (cTo && cTo < today) {
                    return req.error(400, 'MSG_EXPIRED_VERSION_READONLY');
                }

                // Future version – valid_from must remain > today
                if (newFrom && newFrom <= today) {
                    return req.error(400, 'MSG_VALID_FROM_FUTURE');
                }
                // valid_to must be > valid_from
                if (newTo && newFrom && newTo <= newFrom) {
                    return req.error(400, 'MSG_VALID_TO_AFTER_FROM');
                }
            }

            await UPDATE(DBVersions)
                .set({
                    assigned_person_ID: version.assigned_person_ID,
                    substitute_person_ID: version.substitute_person_ID,
                    recurrence_week_interval: Number.parseInt(version.recurrence_week_interval) || 1,
                    valid_from: version.valid_from,
                    valid_to: version.valid_to,
                    remarks: version.remarks,
                    modified_at: now,
                    modified_by_ID: creatorID
                })
                .where({ ID: sourceVersionID });

            // Delete removed activities (+ their junction data)
            if (deletedActivityIds && deletedActivityIds.length > 0) {
                for (const id of deletedActivityIds) {
                    await DELETE.from(DBActEquip).where({ activity_ID: id });
                    await DELETE.from(DBActTag).where({ activity_ID: id });
                    await DELETE.from(DBActivities).where({ ID: id });
                }
            }

            // Update or create activities
            for (const a of activities) {
                let actId = a.ID;
                if (a.ID) {
                    await UPDATE(DBActivities)
                        .set({
                            name: a.name, description: a.description,
                            activity_code: a.activity_code,
                            business_partner_ID: a.business_partner_ID,
                            service_product_ID: a.service_product_ID,
                            day_of_week: a.day_of_week,
                            start_time: a.start_time, end_time: a.end_time,
                            modified_at: now,
                            modified_by_ID: creatorID
                        })
                        .where({ ID: a.ID });
                } else {
                    actId = cds.utils.uuid();
                    await INSERT.into(DBActivities).entries({
                        ID: actId,
                        tour_version_ID: sourceVersionID,
                        name: a.name, description: a.description,
                        activity_code: a.activity_code,
                        business_partner_ID: a.business_partner_ID,
                        service_product_ID: a.service_product_ID,
                        day_of_week: a.day_of_week,
                        start_time: a.start_time, end_time: a.end_time,
                        created_at: now, modified_at: now, modified_by_ID: creatorID, creator_ID: creatorID
                    });
                }
                // Sync equipment junction data: delete old, insert new
                await DELETE.from(DBActEquip).where({ activity_ID: actId });
                if (a.equipment_IDs && a.equipment_IDs.length) {
                    for (const eqId of a.equipment_IDs) {
                        await INSERT.into(DBActEquip).entries({ ID: cds.utils.uuid(), activity_ID: actId, equipment_ID: eqId });
                    }
                }
                // Sync tag junction data: delete old, insert new
                await DELETE.from(DBActTag).where({ activity_ID: actId });
                if (a.tag_IDs && a.tag_IDs.length) {
                    for (const tagId of a.tag_IDs) {
                        await INSERT.into(DBActTag).entries({ ID: cds.utils.uuid(), activity_ID: actId, tag_ID: tagId });
                    }
                }
            }

            return SELECT.one.from(TourVersions).where({ ID: sourceVersionID });
        }
    });

    // ------------------------------------------------------------------
    // assignPersonToTour
    // ------------------------------------------------------------------
    srv.on('assignPersonToTour', async (req) => {
        const { tourVersionID, personID } = req.data;

        const tourVersion = await SELECT.one.from(TourVersions).where({ ID: tourVersionID });
        if (!tourVersion) return req.error(404, 'MSG_TOUR_VERSION_NOT_FOUND', null, [tourVersionID]);

        const person = await SELECT.one.from(Persons).where({ ID: personID });
        if (!person) return req.error(404, 'MSG_PERSON_NOT_FOUND', null, [personID]);

        await UPDATE(TourVersions)
            .set({ assigned_person_ID: personID })
            .where({ ID: tourVersionID });

        return `${person.first_name} ${person.last_name} has been assigned to tour version ${tourVersionID}.`;
    });

    // ------------------------------------------------------------------
    // substituteTourAssignment
    // ------------------------------------------------------------------
    srv.on('substituteTourAssignment', async (req) => {
        const { tourVersionID, newPersonID, validFrom } = req.data;

        const original = await SELECT.one.from(TourVersions).where({ ID: tourVersionID });
        if (!original) return req.error(404, 'MSG_TOUR_VERSION_NOT_FOUND', null, [tourVersionID]);

        // Create new substitute version
        const newVersion = {
            ID: cds.utils.uuid(),
            tour_ID: original.tour_ID,
            assigned_person_ID: newPersonID,
            valid_from: validFrom,
            creator_ID: '00010000-0000-4000-8000-000000000001'
        };

        await INSERT.into(TourVersions).entries(newVersion);
        return 'Substitute successfully created.';
    });

    // ------------------------------------------------------------------
    // syncTours – Daily sync endpoint (stub without functionality)
    //             Will be called by scheduler later
    // ------------------------------------------------------------------
    srv.on('syncTours', async (req) => {
        const { tourID, periodDays } = req.data;
        const db = await cds.connect.to('db');
        const { Sync_Log: SyncLog, Tour } = db.entities('fsm');

        // TODO: The actual sync logic will be implemented here
        // Currently: Stub – only creates a log entry per tour

        const filter = tourID ? { ID: tourID } : { status: 'active' };
        const tours = await SELECT.from(Tour)
            .where(filter)
            .columns('ID', 'name', 'sync_period_days');

        const now = new Date().toISOString();
        let count = 0;

        for (const tour of tours) {
            const logId = cds.utils.uuid();
            await INSERT.into(SyncLog).entries({
                ID: logId,
                tour_ID: tour.ID,
                status: 'success',
                message: 'Sync stub executed (no functionality)',
                started_at: now,
                finished_at: now,
                created_at: now
            });
            await UPDATE(Tour).set({
                last_sync_status: 'success',
                last_sync_at: now
            }).where({ ID: tour.ID });
            count++;
        }

        return `Synchronization completed: ${count} tour(s) processed.`;
    });
};
