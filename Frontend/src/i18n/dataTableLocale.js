export function getDataTableLanguage(t, overrides = {}) {
    return {
        search: t("dt.search"),
        lengthMenu: t("dt.lengthMenu"),
        info: t("dt.info"),
        infoEmpty: t("dt.infoEmpty"),
        infoFiltered: t("dt.infoFiltered"),
        zeroRecords: t("dt.zeroRecords"),
        emptyTable: t("dt.emptyTable"),
        loadingRecords: t("dt.loadingRecords"),
        processing: t("dt.processing"),
        paginate: {
            first: t("dt.first"),
            last: t("dt.last"),
            next: t("dt.next"),
            previous: t("dt.previous"),
        },
        ...overrides,
    };
}
