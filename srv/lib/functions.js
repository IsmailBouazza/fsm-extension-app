const cds = require('@sap/cds');

// ============================================================================
// Custom Functions: getToursForDay, getActivities, etc.
// ============================================================================

module.exports = function (srv) {

    const {
        Persons, Tours, TourVersions, ActivityTemplates
    } = cds.entities('FieldServiceManagementService');

    // ------------------------------------------------------------------
    // getActiveTours – all active tours
    // ------------------------------------------------------------------
    srv.on('getActiveTours', async (req) => {
        const today = new Date().toISOString().split('T')[0];

        return SELECT.from(Tours).where({
            status: 'active',
            valid_from: { '<=': today },
            valid_to: { '>=': today }
        });
    });

    // ------------------------------------------------------------------
    // getActivitiesForTourVersion
    // ------------------------------------------------------------------
    srv.on('getActivitiesForTourVersion', async (req) => {
        const { tourVersionID } = req.data;

        return SELECT.from(ActivityTemplates)
            .where({ tour_version_ID: tourVersionID })
            .orderBy('start_time');
    });


    // ------------------------------------------------------------------
    // getCalendarEntries – Calculate calendar preview server-side
    // Lazy: only calculate the requested range (rangeFrom … rangeTo)
    // ------------------------------------------------------------------
    srv.on('getCalendarEntries', async (req) => {
        const { tourID, rangeFrom, rangeTo } = req.data;

        // 1) Tour laden
        const tour = await SELECT.one.from(Tours).where({ ID: tourID });
        if (!tour) return req.error(404, 'MSG_TOUR_NOT_FOUND');

        // 2) Load versions with Activities + Person (excluding deleted)
        const aVersions = await SELECT.from(TourVersions, v => {
            v('*'),
                v.assigned_person(p => { p.first_name, p.last_name }),
                v.activities(a => {
                    a('*'),
                        a.business_partner(bp => { bp.name })
                })
        }).where({ tour_ID: tourID, deleted_at: null });

        if (!aVersions.length) return { appointments: [], legend: [], startDate: rangeFrom };

        // 3) Sort: valid_from descending (latest valid_from first)
        aVersions.sort((a, b) => {
            if (!a.valid_from && !b.valid_from) return 0;
            if (!a.valid_from) return 1;
            if (!b.valid_from) return -1;
            return a.valid_from > b.valid_from ? -1 : a.valid_from < b.valid_from ? 1 : 0;
        });

        // Determine effective range: start from today if no explicit range
        let sEarliestFrom = new Date().toISOString().split('T')[0];
        // Find the earliest valid_from of all versions (for startDate return value)
        let sFirstVersionFrom = null;
        for (const v of aVersions) {
            if (v.valid_from && (!sFirstVersionFrom || v.valid_from < sFirstVersionFrom)) {
                sFirstVersionFrom = v.valid_from;
            }
        }

        let sFrom = rangeFrom || sEarliestFrom;
        let sTo = rangeTo;
        if (!sTo) {
            const dFb = new Date(sFrom);
            dFb.setMonth(dFb.getMonth() + 2);
            sTo = toISO(dFb);
        }

        // 4) Legend: one color per person
        const TYPES = ['Type01', 'Type02', 'Type03', 'Type04', 'Type05',
            'Type06', 'Type07', 'Type08', 'Type09', 'Type10'];
        const mPerson = {};
        let iIdx = 0;
        for (const v of aVersions) {
            const pid = v.assigned_person_ID;
            if (pid && !mPerson[pid]) {
                const ap = v.assigned_person;
                const sName = ap
                    ? ((ap.first_name || '') + ' ' + (ap.last_name || '')).trim()
                    : 'Person';
                mPerson[pid] = { type: TYPES[iIdx % TYPES.length], name: sName };
                iIdx++;
            }
        }

        const legend = Object.values(mPerson).map(p => ({ name: p.name, type: p.type }));

        // 5) Iterate weeks, only within range
        function toISO(dt) {
            return dt.getFullYear() + '-' +
                ('0' + (dt.getMonth() + 1)).slice(-2) + '-' +
                ('0' + dt.getDate()).slice(-2);
        }

        // Helper: get Monday of a date's week
        function getMonday(dateStr) {
            const p = dateStr.split('-');
            const dt = new Date(Number.parseInt(p[0]), Number.parseInt(p[1]) - 1, Number.parseInt(p[2]));
            const dow = dt.getDay();
            const off = dow === 0 ? -6 : 1 - dow;
            dt.setDate(dt.getDate() + off);
            return dt;
        }

        // Monday of the range start week
        const dRangeMonday = getMonday(sFrom);
        const d = new Date(dRangeMonday);

        const rtp = sTo.split('-');
        const dTo = new Date(Number.parseInt(rtp[0]), Number.parseInt(rtp[1]) - 1, Number.parseInt(rtp[2]));

        const appointments = [];

        while (d <= dTo) {
            const sCursorMon = toISO(d);

            // Find active version for this week (valid_from <= cursor, valid_to >= cursor or null)
            let winner = null;
            for (const v of aVersions) {
                const vFromOk = !v.valid_from || v.valid_from <= sCursorMon;
                const vToOk = !v.valid_to || v.valid_to >= sCursorMon;
                if (vFromOk && vToOk) {
                    winner = v;
                    break;
                }
            }

            if (winner?.activities) {
                // Recurrence check: use version's own valid_from as base
                const iRecurrence = Number.parseInt(winner.recurrence_week_interval) || 1;
                let isRecurrenceWeek = true;

                if (iRecurrence > 1 && winner.valid_from) {
                    const dVersionMonday = getMonday(winner.valid_from);
                    const diffMs = d.getTime() - dVersionMonday.getTime();
                    const iWeekIndex = Math.round(diffMs / (7 * 24 * 60 * 60 * 1000));
                    isRecurrenceWeek = iWeekIndex >= 0 && iWeekIndex % iRecurrence === 0;
                }

                if (isRecurrenceWeek) {
                    const personInfo = mPerson[winner.assigned_person_ID] || { type: 'Type01', name: 'Unbekannt' };

                    for (const act of winner.activities) {
                        const iDayOffset = (Number.parseInt(act.day_of_week) || 1) - 1;
                        const dDay = new Date(d);
                        dDay.setDate(dDay.getDate() + iDayOffset);
                        const sCursor = toISO(dDay);
                        if (sCursor < sFrom || sCursor > sTo) continue;

                        const sStartT = act.start_time || '08:00:00';
                        const sEndT = act.end_time || '09:00:00';
                        const sp = sStartT.split(':');
                        const ep = sEndT.split(':');

                        const dApptStart = new Date(dDay.getFullYear(), dDay.getMonth(), dDay.getDate(),
                            Number.parseInt(sp[0]), Number.parseInt(sp[1]), 0);
                        const dApptEnd = new Date(dDay.getFullYear(), dDay.getMonth(), dDay.getDate(),
                            Number.parseInt(ep[0]), Number.parseInt(ep[1]), 0);

                        const sBpName = act.business_partner ? act.business_partner.name : '';

                        appointments.push({
                            startDate: dApptStart.toISOString(),
                            endDate: dApptEnd.toISOString(),
                            title: act.name || 'Stopp',
                            text: sBpName,
                            description: personInfo.name,
                            type: personInfo.type
                        });
                    }
                }
            }
            d.setDate(d.getDate() + 7);
        }

        return { appointments, legend, startDate: sEarliestFrom };
    });

};
