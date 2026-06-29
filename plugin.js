(function initStockAssetCleanupPlugin() {
  const store = window.StockAssetCleanupSettings;
  const core = window.StockAssetCleanupCore;
  let pluginPath = null;
  let appConfig = store.getConfig();
  let currentReport = null;
  let currentMode = "vector";
  let currentSourceId = appConfig.lastSelectedSourceId;
  let scanInProgress = false;
  let autoScanTimer = null;

  const cleanupView = document.getElementById("cleanupView");
  const settingsPanel = document.getElementById("settingsPanel");
  const scanBtn = document.getElementById("scanBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const applyBtn = document.getElementById("applyBtn");
  const moveBtn = document.getElementById("moveBtn");
  const moveBtnLabel = document.getElementById("moveBtnLabel");
  const closeBtn = document.getElementById("closeBtn");
  const settingsBtn = document.getElementById("settingsBtn");
  const sourceSelect = document.getElementById("sourceSelect");
  const modeInputs = Array.from(document.querySelectorAll('input[name="cleanupMode"]'));
  const status = document.getElementById("status");
  const reportView = document.getElementById("reportView");

  const settingsController = window.StockAssetCleanupSettingsUi.createSettingsController({
    store,
    core,
    getPluginPath() {
      return pluginPath;
    },
    elements: {
      settingsStatus: document.getElementById("settingsStatus"),
      sourceList: document.getElementById("sourceList"),
      sourceScopeInput: document.getElementById("sourceScopeInput"),
      sourceNameInput: document.getElementById("sourceNameInput"),
      sourcePrefixInput: document.getElementById("sourcePrefixInput"),
      acknowledgementTagInput: document.getElementById("acknowledgementTagInput"),
      addAcknowledgementTagInput: document.getElementById("addAcknowledgementTagInput"),
      sourceTagInput: document.getElementById("sourceTagInput"),
      sourceTagOptions: document.getElementById("sourceTagOptions"),
      filenameDelimiterInput: document.getElementById("filenameDelimiterInput"),
      sourceLiteralInput: document.getElementById("sourceLiteralInput"),
      sourcePositionInput: document.getElementById("sourcePositionInput"),
      sourceIdPositionInput: document.getElementById("sourceIdPositionInput"),
      sourceIdFormatInput: document.getElementById("sourceIdFormatInput"),
      creatorModeInput: document.getElementById("creatorModeInput"),
      urlTemplateVectorInput: document.getElementById("urlTemplateVectorInput"),
      urlTemplatePhotoInput: document.getElementById("urlTemplatePhotoInput"),
      urlTemplateDefaultInput: document.getElementById("urlTemplateDefaultInput"),
      notesTemplateInput: document.getElementById("notesTemplateInput"),
      sourcePatternInput: document.getElementById("sourcePatternInput"),
      sourceFlagsInput: document.getElementById("sourceFlagsInput"),
      patternSampleInput: document.getElementById("patternSampleInput"),
      patternTestResult: document.getElementById("patternTestResult"),
      addSourceBtn: document.getElementById("addSourceBtn"),
      deleteSourceBtn: document.getElementById("deleteSourceBtn"),
      testPatternBtn: document.getElementById("testPatternBtn"),
      settingsBackBtn: document.getElementById("settingsBackBtn"),
      settingsSaveBtn: document.getElementById("settingsSaveBtn"),
      vectorDestinationInput: document.getElementById("vectorDestinationInput"),
      vectorDestinationList: document.getElementById("vectorDestinationList"),
      vectorDestinationPreview: document.getElementById("vectorDestinationPreview"),
      photoDestinationInput: document.getElementById("photoDestinationInput"),
      photoDestinationList: document.getElementById("photoDestinationList"),
      photoDestinationPreview: document.getElementById("photoDestinationPreview"),
      destinationPickerHint: document.getElementById("destinationPickerHint")
    },
    onSaved(nextConfig) {
      appConfig = store.cloneConfig(nextConfig);
      currentSourceId = appConfig.lastSelectedSourceId;
      populateSourceSelect();
      updateModeUi(currentMode);
      hideSettingsPanel();
      resetReportState(statusHint());
    },
    onClose() {
      hideSettingsPanel();
    }
  });

  function getSelectedMode() {
    const selected = modeInputs.find((input) => input.checked);
    return selected ? selected.value : "vector";
  }

  function getActiveSource() {
    return store.getSourceById(appConfig, currentSourceId);
  }

  function populateSourceSelect() {
    const previous = currentSourceId;
    sourceSelect.innerHTML = appConfig.sources.map((source) => `
      <option value="${source.id}">${source.name}</option>
    `).join("");
    if (appConfig.sources.some((source) => source.id === previous)) {
      currentSourceId = previous;
    } else {
      currentSourceId = appConfig.sources[0] ? appConfig.sources[0].id : null;
    }
    sourceSelect.value = currentSourceId || "";
    appConfig.lastSelectedSourceId = currentSourceId;
  }

  function getDestinations() {
    return appConfig.destinations || store.DEFAULT_DESTINATIONS;
  }

  function getAcknowledgementTag() {
    return String(appConfig.acknowledgementTag || store.DEFAULT_ACKNOWLEDGEMENT_TAG || "").trim();
  }

  function moveButtonLabel(mode) {
    const destinations = getDestinations();
    const destination = mode === "photo" ? destinations.photo : destinations.vector;
    const name = destination && destination.folderName ? destination.folderName : "destination folder";
    return `Move to ${name}`;
  }

  function statusHint() {
    const source = getActiveSource();
    const sourceLabel = source ? source.name : "a source";
    const modeLabel = currentMode === "photo" ? "Photo" : "Vector";
    return `${modeLabel} mode · ${sourceLabel}: select a folder in Eagle, then scan.`;
  }

  function updateModeUi(mode) {
    currentMode = mode;
    moveBtnLabel.textContent = moveButtonLabel(mode);
  }

  function resetReportState(message) {
    currentReport = null;
    renderReport(null);
    downloadBtn.disabled = true;
    applyBtn.disabled = true;
    moveBtn.disabled = true;
    moveBtn.removeAttribute("title");
    if (message) setStatus(message, "");
  }

  function setStatus(message, kind) {
    status.textContent = message;
    status.className = `status${kind ? ` ${kind}` : ""}`;
  }

  function showSettingsPanel() {
    cleanupView.classList.add("hidden");
    settingsPanel.classList.remove("hidden");
    settingsController.open(appConfig);
  }

  function hideSettingsPanel() {
    settingsPanel.classList.add("hidden");
    cleanupView.classList.remove("hidden");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function renderSection(title, rows, options) {
    const config = options || {};
    const countClass = config.countClass ? ` ${config.countClass}` : "";
    const pillClass = config.pillClass || "";
    const rowsHtml = rows.length ? renderTableRows(rows, pillClass) : `<div class="empty">None</div>`;
    return `
      <div class="section">
        <div class="section-header">
          <h2>${escapeHtml(title)}</h2>
          <span class="count${countClass}">${escapeHtml(String(rows.length))}</span>
        </div>
        ${rowsHtml}
      </div>
    `;
  }

  function hasApplyActions(report) {
    if (!report) return false;
    return (report.trashCandidates || []).length > 0 ||
      (report.tagCandidates || []).length > 0 ||
      (report.acknowledgementTagCandidates || []).length > 0 ||
      (report.renameCandidates || []).length > 0 ||
      (report.notesCandidates || []).length > 0;
  }

  function rowDetail(row) {
    if (row.newName) return `→ ${row.newName}`;
    if (row.tag) return `+ ${row.tag}`;
    if (row.sourceUrl) return row.sourceUrl;
    if (row.toFolderName) return `→ ${row.toFolderName}`;
    return row.reason || "";
  }

  function renderTableRows(rows, pillClass) {
    if (!rows.length) {
      return `<div class="empty">None</div>`;
    }
    const body = rows.map((row) => `
      <tr>
        <td class="name">${escapeHtml(row.name || row.id)}</td>
        <td>${escapeHtml(row.ext || "")}</td>
        <td><span class="pill ${pillClass}">${escapeHtml(rowDetail(row))}</span></td>
      </tr>
    `).join("");
    return `
      <table>
        <thead>
          <tr><th>Name</th><th style="width:64px">Ext</th><th style="width:260px">Action</th></tr>
        </thead>
        <tbody>${body}</tbody>
      </table>
    `;
  }

  function renderReport(report) {
    if (!report) {
      reportView.className = "empty";
      reportView.textContent = "No report generated yet.";
      return;
    }

    reportView.className = "";
    const modeLabel = report.mode === "photo" ? "Photo" : "Vector";
    const sourceLabel = report.source ? report.source.name : "Unknown source";
    const moveSectionTitle = report.movePolicy && report.movePolicy.destinationFolderName
      ? `Move To ${report.movePolicy.destinationFolderName}`
      : "Move";
    reportView.innerHTML = `
      <div class="meta">
        <span><strong>${escapeHtml(report.folder.name || report.folder.id || "Unknown")}</strong></span>
        <span>${escapeHtml(sourceLabel)}</span>
        <span>${escapeHtml(modeLabel)} mode</span>
        <span>${escapeHtml(String(report.counts.scannedItems))} items</span>
        <span>${escapeHtml(String(report.folder.scannedFolderCount || 1))} folders</span>
        <span>${escapeHtml(String(report.counts.bundleGroups))} bundles</span>
        <span>${escapeHtml(report.generatedAt)}</span>
      </div>
      ${renderSection("Trash", report.trashCandidates, { pillClass: "trash", countClass: report.trashCandidates.length ? "attention" : "" })}
      ${renderSection("Rename", report.renameCandidates, {})}
      ${renderSection("Tag", report.tagCandidates, {})}
      ${renderSection("Acknowledgement Tag", report.acknowledgementTagCandidates || [], {})}
      ${renderSection("Notes / URL", report.notesCandidates || [], {})}
      ${renderSection(moveSectionTitle, report.moveCandidates, {})}
      ${renderSection("Needs Review", report.ambiguousItems, { pillClass: "review", countClass: report.ambiguousItems.length ? "review" : "" })}
      ${renderSection("Skipped / Protected", report.keptItems, {})}
    `;
  }

  function ensureEagle() {
    if (!window.eagle) {
      throw new Error("Eagle Plugin API is unavailable. Open this tool inside Eagle.");
    }
  }

  function isMockMode() {
    return !window.eagle && window.StockAssetCleanupMock;
  }

  function renderMockReport() {
    const source = getActiveSource();
    currentReport = window.StockAssetCleanupMock.createMockReport(core, currentMode, source);
    renderReport(currentReport);
    downloadBtn.disabled = false;
    applyBtn.disabled = !hasApplyActions(currentReport);
    updateMoveButtonState(currentReport);
    setStatus(`Local mock preview (${source.name}, ${currentMode} mode). Eagle actions are disabled outside Eagle.`, "ok");
  }

  function formatScanSummary(report, source) {
    const modeLabel = report.mode === "photo" ? "Photo" : "Vector";
    const trashSummary = report.trashCandidates.length > 0
      ? `${report.trashCandidates.length} item(s) are eligible for Eagle trash; `
      : "";
    const moveNote = report.movePolicy && report.movePolicy.disabled && report.movePolicy.disabledReason
      ? ` ${report.movePolicy.disabledReason}`
      : "";
    const ackCount = (report.acknowledgementTagCandidates || []).length;
    const ackSummary = ackCount > 0
      ? ` ${ackCount} item(s) need creator acknowledgement tagging;`
      : "";
    return `${source.name} · ${modeLabel} scan across ${report.folder.scannedFolderCount || 1} folder(s). ${trashSummary}${report.tagCandidates.length} item(s) need source tagging;${ackSummary} ${report.renameCandidates.length} item(s) can be renamed; ${(report.notesCandidates || []).length} item(s) can receive notes/URL metadata.${moveNote}`;
  }

  function formatApplySummary(applyRecord) {
    const results = applyRecord && Array.isArray(applyRecord.results) ? applyRecord.results : [];
    const countFor = (action) => results.filter((result) => result.action === action && result.success).length;
    const totalFor = (action) => results.filter((result) => result.action === action).length;
    return `Apply complete. Tagged ${countFor("tag")}/${totalFor("tag")}; acknowledgement tagged ${countFor("ack-tag")}/${totalFor("ack-tag")}; renamed ${countFor("rename")}/${totalFor("rename")}; updated notes/URL on ${countFor("notes")}/${totalFor("notes")}; moved ${countFor("trash")}/${totalFor("trash")} to Eagle trash.`;
  }

  function formatMoveSummary(moveRecord, destinationName) {
    const results = moveRecord && Array.isArray(moveRecord.results) ? moveRecord.results : [];
    const successCount = results.filter((result) => result.success).length;
    return `Move complete. ${successCount}/${results.length} item(s) moved to ${destinationName}.`;
  }

  function formatApplyConfirmMessage(sourceTag, trashCandidates, tagCandidates, acknowledgementTagCandidates, acknowledgementTag, renameCandidates, notesCandidates) {
    const lines = ["Apply these actions?", ""];
    if (trashCandidates.length > 0) {
      lines.push(`• Move ${trashCandidates.length} item(s) to Eagle trash`);
    }
    if (tagCandidates.length > 0) {
      lines.push(`• Add ${sourceTag} to ${tagCandidates.length} item(s)`);
    }
    if (acknowledgementTagCandidates.length > 0) {
      lines.push(`• Add ${acknowledgementTag} to ${acknowledgementTagCandidates.length} item(s)`);
    }
    if (renameCandidates.length > 0) {
      lines.push(`• Rename ${renameCandidates.length} item(s)`);
    }
    if (notesCandidates.length > 0) {
      lines.push(`• Update notes/URL on ${notesCandidates.length} item(s)`);
    }
    lines.push("", "Trash is reversible from Eagle trash.");
    return lines.join("\n");
  }

  function formatMoveConfirmMessage(moveCandidates, destinationName, itemLabel) {
    return [
      `Move ${moveCandidates.length} remaining ${itemLabel} item(s)?`,
      "",
      `Destination: ${destinationName}`,
      "",
      "Items will be removed from the scanned folder.",
      "Other folder memberships will be preserved."
    ].join("\n");
  }

  function updateMoveButtonState(report) {
    if (!report) {
      moveBtn.disabled = true;
      moveBtn.removeAttribute("title");
      return;
    }
    const moveDisabled = report.movePolicy && report.movePolicy.disabled
      ? true
      : report.moveCandidates.length === 0;
    moveBtn.disabled = moveDisabled;
    if (report.movePolicy && report.movePolicy.disabled && report.movePolicy.disabledReason) {
      moveBtn.title = report.movePolicy.disabledReason;
    } else {
      moveBtn.removeAttribute("title");
    }
  }

  function updateReportUi(report, statusMessage, statusKind) {
    currentReport = report;
    renderReport(currentReport);
    downloadBtn.disabled = !currentReport;
    applyBtn.disabled = !hasApplyActions(currentReport);
    updateMoveButtonState(currentReport);
    if (statusMessage) setStatus(statusMessage, statusKind || "ok");
  }

  async function rescanFromReport(baseReport) {
    const selectedFolderIds = Array.isArray(baseReport.folder.scannedFolderIds) && baseReport.folder.scannedFolderIds.length > 0
      ? baseReport.folder.scannedFolderIds.slice()
      : [baseReport.folder.id].filter(Boolean);
    const folder = {
      id: baseReport.folder.id,
      name: baseReport.folder.name || ""
    };
    const mode = baseReport.mode || currentMode;
    const source = baseReport.source && baseReport.source.id
      ? store.getSourceById(appConfig, baseReport.source.id)
      : getActiveSource();
    const items = await getItemsForFolderSubtree(selectedFolderIds);
    return core.buildReport(items || [], folder, {
      selectedFolderId: folder.id,
      selectedFolderIds,
      mode,
      source,
      destinations: getDestinations(),
      acknowledgementTag: getAcknowledgementTag()
    });
  }

  async function refreshReportAfterAction(baseReport, actionRecord, summaryText) {
    setStatus(`${summaryText} Refreshing report...`, "");
    try {
      const refreshed = await rescanFromReport(baseReport);
      if (actionRecord.apply) refreshed.apply = actionRecord.apply;
      if (actionRecord.move) refreshed.move = actionRecord.move;
      const source = refreshed.source && refreshed.source.id
        ? store.getSourceById(appConfig, refreshed.source.id)
        : getActiveSource();
      updateReportUi(refreshed, `${summaryText} ${formatScanSummary(refreshed, source)}`, "ok");
    } catch (error) {
      const fallback = JSON.parse(JSON.stringify(baseReport));
      if (actionRecord.apply) fallback.apply = actionRecord.apply;
      if (actionRecord.move) fallback.move = actionRecord.move;
      updateReportUi(
        fallback,
        `${summaryText} Could not refresh the report automatically: ${error.message || String(error)}`,
        "error"
      );
    }
  }

  function flattenFolders(folders, parentId, acc) {
    for (const folder of folders || []) {
      acc.set(folder.id, { id: folder.id, name: folder.name || "", parent: folder.parent || parentId || null });
      flattenFolders(folder.children || [], folder.id, acc);
    }
    return acc;
  }

  function findFolderById(folders, folderId) {
    for (const folder of folders || []) {
      if (folder.id === folderId) return folder;
      const child = findFolderById(folder.children || [], folderId);
      if (child) return child;
    }
    return null;
  }

  function collectFolderSubtreeIds(folder) {
    if (!folder || !folder.id) return [];
    const ids = [folder.id];
    for (const child of folder.children || []) {
      ids.push(...collectFolderSubtreeIds(child));
    }
    return ids;
  }

  function folderHasExcludedAncestor(folder, allFolders) {
    const byId = flattenFolders(allFolders || [], null, new Map());
    let current = folder && folder.id ? byId.get(folder.id) || folder : null;
    const seen = new Set();
    while (current && current.id && !seen.has(current.id)) {
      seen.add(current.id);
      if (current.name === "Jesus That's Weird") return true;
      current = current.parent ? byId.get(current.parent) : null;
    }
    return folder && folder.name === "Jesus That's Weird";
  }

  async function getSelectedFolder() {
    const selected = await eagle.folder.get({ isSelected: true, fullDetails: true });
    if (!Array.isArray(selected) || selected.length === 0) {
      throw new Error("No Eagle folder is selected. Select an imported folder in Eagle, then scan.");
    }
    if (selected.length > 1) {
      throw new Error("Multiple Eagle folders are selected. Select exactly one folder for cleanup.");
    }
    return selected[0];
  }

  async function getItemsForFolderSubtree(folderIds) {
    const itemById = new Map();
    for (const folderId of folderIds) {
      const items = await eagle.item.get({ folders: [folderId] });
      for (const item of items || []) {
        if (item && item.id) {
          itemById.set(item.id, item);
        }
      }
    }
    return Array.from(itemById.values());
  }

  function isCleanupViewVisible() {
    return settingsPanel.classList.contains("hidden");
  }

  function scheduleAutoScan() {
    if (!isCleanupViewVisible() || scanInProgress) return;
    window.clearTimeout(autoScanTimer);
    autoScanTimer = window.setTimeout(() => {
      scanSelectedFolder();
    }, 100);
  }

  function bindAutoScanOnFocus() {
    if (!window.eagle || typeof eagle.onPluginShow !== "function") return;
    eagle.onPluginShow(() => {
      scheduleAutoScan();
    });
  }

  async function scanSelectedFolder() {
    if (scanInProgress) return;

    if (isMockMode()) {
      renderMockReport();
      return;
    }

    ensureEagle();
    const source = getActiveSource();
    setStatus(`Scanning selected folder for ${source.name}...`, "");
    scanBtn.disabled = true;
    applyBtn.disabled = true;
    moveBtn.disabled = true;
    downloadBtn.disabled = true;
    scanInProgress = true;

    try {
      const folder = await getSelectedFolder();
      const allFolders = await eagle.folder.get({ getAllHierarchy: true, fullDetails: true });
      if (folderHasExcludedAncestor(folder, allFolders)) {
        throw new Error("Selected folder is inside Jesus That's Weird, which is excluded from this cleanup.");
      }

      const selectedSubtree = findFolderById(allFolders, folder.id) || folder;
      const selectedFolderIds = collectFolderSubtreeIds(selectedSubtree);
      const items = await getItemsForFolderSubtree(selectedFolderIds);
      const report = core.buildReport(items || [], folder, {
        selectedFolderId: folder.id,
        selectedFolderIds,
        mode: currentMode,
        source,
        destinations: getDestinations(),
        acknowledgementTag: getAcknowledgementTag()
      });
      updateReportUi(report, formatScanSummary(report, source), "ok");
    } catch (error) {
      currentReport = null;
      renderReport(null);
      setStatus(error.message || String(error), "error");
    } finally {
      scanInProgress = false;
      scanBtn.disabled = false;
    }
  }

  function downloadReport() {
    if (!currentReport) return;
    const blob = new Blob([JSON.stringify(currentReport, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const sourceSlug = currentReport.source ? currentReport.source.id : "source";
    link.download = `stock-asset-cleanup-${sourceSlug}-${currentReport.folder.name || currentReport.folder.id}-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function mergeTags(existingTags, tagToAdd) {
    const tags = Array.isArray(existingTags) ? existingTags.slice() : [];
    if (!tags.some((tag) => String(tag).toLowerCase() === String(tagToAdd).toLowerCase())) {
      tags.push(tagToAdd);
    }
    return tags;
  }

  async function applyReportActions() {
    if (isMockMode()) {
      setStatus("Apply is disabled in local mock preview.", "error");
      return;
    }

    ensureEagle();
    if (!currentReport) return;
    const reportContext = currentReport;
    const trashCandidates = reportContext.trashCandidates || [];
    const tagCandidates = reportContext.tagCandidates || [];
    const acknowledgementTagCandidates = reportContext.acknowledgementTagCandidates || [];
    const renameCandidates = reportContext.renameCandidates || [];
    const notesCandidates = reportContext.notesCandidates || [];
    const sourceTag = reportContext.tagPolicy && reportContext.tagPolicy.tag
      ? reportContext.tagPolicy.tag
      : getActiveSource().sourceTag;
    const acknowledgementTag = reportContext.acknowledgementTagPolicy && reportContext.acknowledgementTagPolicy.tag
      ? reportContext.acknowledgementTagPolicy.tag
      : getAcknowledgementTag();
    if (!hasApplyActions(reportContext)) {
      setStatus("No actions in the current report.", "");
      return;
    }

    const confirmed = window.confirm(formatApplyConfirmMessage(
      sourceTag,
      trashCandidates,
      tagCandidates,
      acknowledgementTagCandidates,
      acknowledgementTag,
      renameCandidates,
      notesCandidates
    ));
    if (!confirmed) return;

    scanBtn.disabled = true;
    downloadBtn.disabled = true;
    applyBtn.disabled = true;
    moveBtn.disabled = true;
    setStatus("Applying frozen report candidates...", "");

    const trashResults = [];
    for (const candidate of trashCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          trashResults.push({ id: candidate.id, success: false, action: "trash", error: "item-not-found" });
          continue;
        }
        const ok = await item.moveToTrash();
        trashResults.push({ id: candidate.id, success: !!ok, action: "trash" });
      } catch (error) {
        trashResults.push({ id: candidate.id, success: false, action: "trash", error: error.message || String(error) });
      }
    }

    const tagResults = [];
    for (const candidate of tagCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          tagResults.push({ id: candidate.id, success: false, action: "tag", error: "item-not-found" });
          continue;
        }
        item.tags = mergeTags(item.tags, candidate.tag || sourceTag);
        const ok = await item.save();
        tagResults.push({ id: candidate.id, success: !!ok, action: "tag" });
      } catch (error) {
        tagResults.push({ id: candidate.id, success: false, action: "tag", error: error.message || String(error) });
      }
    }

    const ackTagResults = [];
    for (const candidate of acknowledgementTagCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          ackTagResults.push({ id: candidate.id, success: false, action: "ack-tag", error: "item-not-found" });
          continue;
        }
        item.tags = mergeTags(item.tags, candidate.tag || acknowledgementTag);
        const ok = await item.save();
        ackTagResults.push({ id: candidate.id, success: !!ok, action: "ack-tag" });
      } catch (error) {
        ackTagResults.push({ id: candidate.id, success: false, action: "ack-tag", error: error.message || String(error) });
      }
    }

    const renameResults = [];
    for (const candidate of renameCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          renameResults.push({ id: candidate.id, success: false, action: "rename", error: "item-not-found" });
          continue;
        }
        item.name = candidate.newName;
        const ok = await item.save();
        renameResults.push({ id: candidate.id, success: !!ok, action: "rename", newName: candidate.newName });
      } catch (error) {
        renameResults.push({ id: candidate.id, success: false, action: "rename", error: error.message || String(error) });
      }
    }

    const notesResults = [];
    for (const candidate of notesCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          notesResults.push({ id: candidate.id, success: false, action: "notes", error: "item-not-found" });
          continue;
        }
        if (candidate.notesText) {
          item.annotation = core.mergeAnnotation(item.annotation, candidate.notesText);
        }
        if (candidate.sourceUrl) {
          item.url = candidate.sourceUrl;
        }
        const ok = await item.save();
        notesResults.push({ id: candidate.id, success: !!ok, action: "notes", sourceUrl: candidate.sourceUrl || null });
      } catch (error) {
        notesResults.push({ id: candidate.id, success: false, action: "notes", error: error.message || String(error) });
      }
    }

    const results = [...trashResults, ...tagResults, ...ackTagResults, ...renameResults, ...notesResults];
    const applyRecord = {
      status: results.every((result) => result.success) ? "applied" : "partially-applied",
      appliedAt: new Date().toISOString(),
      results
    };
    await refreshReportAfterAction(reportContext, { apply: applyRecord }, formatApplySummary(applyRecord));
    scanBtn.disabled = false;
  }

  function moveFolders(existingFolders, sourceFolderIds, destinationFolderId) {
    const folders = Array.isArray(existingFolders) ? existingFolders.slice() : [];
    const sourceSet = new Set(Array.isArray(sourceFolderIds) ? sourceFolderIds : [sourceFolderIds].filter(Boolean));
    const nextFolders = folders.filter((folderId) => !sourceSet.has(folderId));
    if (!nextFolders.includes(destinationFolderId)) {
      nextFolders.push(destinationFolderId);
    }
    return nextFolders;
  }

  async function moveRemainingToDestination() {
    if (isMockMode()) {
      setStatus("Move is disabled in local mock preview.", "error");
      return;
    }

    ensureEagle();
    if (!currentReport) return;
    const reportContext = currentReport;
    const moveCandidates = reportContext.moveCandidates || [];
    if (moveCandidates.length === 0) {
      setStatus("No remaining items to move.", "");
      return;
    }

    const destinationName = reportContext.movePolicy.destinationFolderName;
    const destinationId = reportContext.movePolicy.destinationFolderId;
    const itemLabel = reportContext.mode === "photo" ? "photo" : "vector/source";
    const confirmed = window.confirm(formatMoveConfirmMessage(moveCandidates, destinationName, itemLabel));
    if (!confirmed) return;

    scanBtn.disabled = true;
    downloadBtn.disabled = true;
    applyBtn.disabled = true;
    moveBtn.disabled = true;
    setStatus(`Moving remaining ${itemLabel} item(s) to ${destinationName}...`, "");

    const moveAction = reportContext.mode === "photo" ? "move-to-stock-photos" : "move-to-stock-vectors";
    const moveResults = [];
    for (const candidate of moveCandidates) {
      try {
        const item = await eagle.item.getById(candidate.id);
        if (!item) {
          moveResults.push({ id: candidate.id, success: false, action: moveAction, error: "item-not-found" });
          continue;
        }
        item.folders = moveFolders(
          item.folders,
          reportContext.folder.scannedFolderIds || [reportContext.folder.id],
          destinationId
        );
        const ok = await item.save();
        moveResults.push({ id: candidate.id, success: !!ok, action: moveAction, toFolderId: destinationId });
      } catch (error) {
        moveResults.push({ id: candidate.id, success: false, action: moveAction, error: error.message || String(error) });
      }
    }

    const moveRecord = {
      status: moveResults.every((result) => result.success) ? "moved" : "partially-moved",
      movedAt: new Date().toISOString(),
      results: moveResults
    };
    await refreshReportAfterAction(reportContext, { move: moveRecord }, formatMoveSummary(moveRecord, destinationName));
    scanBtn.disabled = false;
  }

  async function closePluginWindow() {
    if (!window.eagle || !eagle.window || typeof eagle.window.hide !== "function") {
      setStatus("Close is only available inside Eagle.", "error");
      return;
    }
    await eagle.window.hide();
  }

  async function initialize() {
    if (window.eagle && typeof eagle.onPluginCreate === "function") {
      await new Promise((resolve) => {
        eagle.onPluginCreate(async (plugin) => {
          pluginPath = plugin.path;
          appConfig = await store.loadConfig(plugin.path);
          currentSourceId = appConfig.lastSelectedSourceId;
          populateSourceSelect();
          updateModeUi(currentMode);
          setStatus(statusHint(), "");
          resolve();
        });
      });
      return;
    }
    appConfig = store.getConfig();
    currentSourceId = appConfig.lastSelectedSourceId;
    populateSourceSelect();
    updateModeUi(currentMode);
    setStatus(statusHint(), "");
  }

  scanBtn.addEventListener("click", scanSelectedFolder);
  downloadBtn.addEventListener("click", downloadReport);
  applyBtn.addEventListener("click", applyReportActions);
  moveBtn.addEventListener("click", moveRemainingToDestination);
  settingsBtn.addEventListener("click", showSettingsPanel);
  closeBtn.addEventListener("click", () => {
    closePluginWindow().catch((error) => {
      setStatus(error.message || String(error), "error");
    });
  });

  sourceSelect.addEventListener("change", () => {
    currentSourceId = sourceSelect.value;
    appConfig.lastSelectedSourceId = currentSourceId;
    if (pluginPath) {
      store.saveConfig(pluginPath, appConfig).catch(() => {});
    }
    resetReportState(statusHint());
  });

  for (const input of modeInputs) {
    input.addEventListener("change", () => {
      const mode = getSelectedMode();
      updateModeUi(mode);
      resetReportState(statusHint());
    });
  }

  updateModeUi(currentMode);
  bindAutoScanOnFocus();
  initialize().then(() => {
    scheduleAutoScan();
  });
})();
