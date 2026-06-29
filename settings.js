(function attachSettingsUi(root) {
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function createSettingsController(options) {
    const store = options.store;
    const elements = options.elements;
    const onSaved = options.onSaved || function noop() {};
    const onClose = options.onClose || function noop() {};

    let draftConfig = store.getConfig();
    let selectedSourceId = draftConfig.sources[0] ? draftConfig.sources[0].id : null;
    let dirty = false;
    let sourceTags = [];
    let folderOptions = [];
    let activeDestinationPicker = null;

    function getEagleOrigin() {
      if (typeof window !== "undefined" && window.location && window.location.origin && window.location.origin !== "null") {
        return window.location.origin;
      }
      return "http://localhost:41595";
    }

    function buildFolderUrl(folderId) {
      if (!folderId) return "";
      return `${getEagleOrigin()}/folder?id=${encodeURIComponent(folderId)}`;
    }

    function destinationPreviewElement(mode) {
      return mode === "photo" ? elements.photoDestinationPreview : elements.vectorDestinationPreview;
    }

    function updateDestinationPreview(mode, folderId) {
      const preview = destinationPreviewElement(mode);
      if (!preview) return;
      preview.textContent = folderId ? buildFolderUrl(folderId) : "";
    }

    function resolveFolderIdForMode(mode) {
      const destination = draftConfig.destinations && draftConfig.destinations[mode]
        ? draftConfig.destinations[mode]
        : null;
      if (!destination) return "";
      if (destination.folderId) return destination.folderId;
      const name = mode === "photo"
        ? elements.photoDestinationInput.value.trim()
        : elements.vectorDestinationInput.value.trim();
      const match = folderOptions.find((option) => option.displayPath === name);
      return match ? match.id : "";
    }

    function refreshDestinationPreviews() {
      updateDestinationPreview("vector", resolveFolderIdForMode("vector"));
      updateDestinationPreview("photo", resolveFolderIdForMode("photo"));
    }

    function formatDisplayPath(name, parentPath) {
      const segment = String(name || "").trim();
      if (!segment) return parentPath || "/";
      const base = parentPath && parentPath !== "/" ? parentPath.replace(/\/$/, "") : "";
      return `${base}/${segment}/`;
    }

    function folderDisplayPath(folder, parentPath) {
      const name = String(folder.name || "").trim();
      if (name.startsWith("/")) {
        return name.endsWith("/") ? name : `${name}/`;
      }
      return formatDisplayPath(name, parentPath || "/");
    }

    function flattenFolderOptions(folders, parentPath, acc) {
      for (const folder of folders || []) {
        const displayPath = folderDisplayPath(folder, parentPath);
        acc.push({ id: folder.id, name: folder.name || "", displayPath });
        flattenFolderOptions(folder.children || [], displayPath, acc);
      }
      return acc;
    }

    function hideDestinationList(mode) {
      const list = mode === "photo" ? elements.photoDestinationList : elements.vectorDestinationList;
      list.classList.add("hidden");
      if (activeDestinationPicker === mode) activeDestinationPicker = null;
    }

    function hideAllDestinationLists() {
      hideDestinationList("vector");
      hideDestinationList("photo");
    }

    function renderDestinationList(mode, query) {
      const list = mode === "photo" ? elements.photoDestinationList : elements.vectorDestinationList;
      const needle = String(query || "").trim().toLowerCase();
      const matches = folderOptions
        .filter((option) => !needle || option.displayPath.toLowerCase().includes(needle))
        .slice(0, 20);
      if (!matches.length) {
        list.innerHTML = `<li class="typeahead-empty">No matching folders</li>`;
      } else {
        list.innerHTML = matches.map((option) => `
          <li>
            <button type="button" class="typeahead-option" data-folder-id="${escapeHtml(option.id)}" data-folder-name="${escapeHtml(option.displayPath)}">
              <span class="typeahead-option-label">${escapeHtml(option.displayPath)}</span>
              <span class="typeahead-option-url">${escapeHtml(buildFolderUrl(option.id))}</span>
            </button>
          </li>
        `).join("");
      }
      list.classList.remove("hidden");
      activeDestinationPicker = mode;
    }

    function fillDestinationInputs() {
      const destinations = draftConfig.destinations || store.DEFAULT_DESTINATIONS;
      elements.vectorDestinationInput.value = destinations.vector ? destinations.vector.folderName : "";
      elements.photoDestinationInput.value = destinations.photo ? destinations.photo.folderName : "";
      refreshDestinationPreviews();
    }

    function fillAcknowledgementTagInput() {
      elements.acknowledgementTagInput.value = draftConfig.acknowledgementTag || store.DEFAULT_ACKNOWLEDGEMENT_TAG || "";
    }

    function readAcknowledgementTagIntoDraft() {
      draftConfig.acknowledgementTag = elements.acknowledgementTagInput.value.trim()
        || store.DEFAULT_ACKNOWLEDGEMENT_TAG;
    }

    function readDestinationsIntoDraft() {
      const vectorName = elements.vectorDestinationInput.value.trim();
      const photoName = elements.photoDestinationInput.value.trim();
      let vectorId = draftConfig.destinations && draftConfig.destinations.vector
        ? draftConfig.destinations.vector.folderId
        : "";
      let photoId = draftConfig.destinations && draftConfig.destinations.photo
        ? draftConfig.destinations.photo.folderId
        : "";

      const vectorMatch = folderOptions.find((option) => option.displayPath === vectorName);
      const photoMatch = folderOptions.find((option) => option.displayPath === photoName);
      if (vectorMatch) vectorId = vectorMatch.id;
      else if (vectorName !== (draftConfig.destinations && draftConfig.destinations.vector
        ? draftConfig.destinations.vector.folderName
        : "")) {
        vectorId = "";
      }
      if (photoMatch) photoId = photoMatch.id;
      else if (photoName !== (draftConfig.destinations && draftConfig.destinations.photo
        ? draftConfig.destinations.photo.folderName
        : "")) {
        photoId = "";
      }

      draftConfig.destinations = store.normalizeDestinations({
        vector: { folderId: vectorId, folderName: vectorName },
        photo: { folderId: photoId, folderName: photoName }
      });
    }

    function selectDestination(mode, folderId, folderName) {
      draftConfig.destinations = store.normalizeDestinations({
        ...(draftConfig.destinations || store.DEFAULT_DESTINATIONS),
        [mode]: { folderId, folderName }
      });
      if (mode === "photo") {
        elements.photoDestinationInput.value = folderName;
      } else {
        elements.vectorDestinationInput.value = folderName;
      }
      hideDestinationList(mode);
      updateDestinationPreview(mode, folderId);
      markDirty();
    }

    async function loadFolderOptions() {
      if (!window.eagle || !eagle.folder || typeof eagle.folder.get !== "function") {
        folderOptions = [];
        elements.vectorDestinationInput.readOnly = true;
        elements.photoDestinationInput.readOnly = true;
        if (elements.destinationPickerHint) {
          elements.destinationPickerHint.textContent = "Folder picker available inside Eagle.";
        }
        return;
      }
      elements.vectorDestinationInput.readOnly = false;
      elements.photoDestinationInput.readOnly = false;
      if (elements.destinationPickerHint) {
        elements.destinationPickerHint.textContent = "Type to search Eagle folders. Select a match to set the destination.";
      }
      try {
        let folders = null;
        if (typeof eagle.folder.getAll === "function") {
          folders = await eagle.folder.getAll();
        }
        if (!Array.isArray(folders) || folders.length === 0) {
          folders = await eagle.folder.get({ getAllHierarchy: true, fullDetails: true });
        }
        folderOptions = flattenFolderOptions(Array.isArray(folders) ? folders : [], "/", []);
        refreshDestinationPreviews();
      } catch (error) {
        folderOptions = [];
        setSettingsStatus(`Could not load Eagle folders: ${error.message || String(error)}`, "error");
      }
    }

    function bindDestinationPicker(mode, input, list) {
      input.addEventListener("focus", () => {
        renderDestinationList(mode, input.value);
      });
      input.addEventListener("input", () => {
        markDirty();
        renderDestinationList(mode, input.value);
        updateDestinationPreview(mode, "");
      });
      input.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          hideDestinationList(mode);
          input.blur();
        }
      });
      list.addEventListener("mousedown", (event) => {
        const button = event.target.closest("[data-folder-id]");
        if (!button) return;
        event.preventDefault();
        selectDestination(mode, button.getAttribute("data-folder-id"), button.getAttribute("data-folder-name"));
      });
    }

    function setSettingsStatus(message, kind) {
      elements.settingsStatus.textContent = message;
      elements.settingsStatus.className = `settings-status${kind ? ` ${kind}` : ""}`;
    }

    function markDirty() {
      dirty = true;
    }

    function getSelectedSource() {
      return draftConfig.sources.find((source) => source.id === selectedSourceId) || null;
    }

    function readEditorIntoDraft() {
      const current = getSelectedSource();
      if (!current) return;
      const name = elements.sourceNameInput.value.trim();
      const nextId = store.slugifyId(name || current.id);
      const scopeMode = elements.sourceScopeInput.value === "folder" ? "folder" : "filename";
      const layout = scopeMode === "folder" ? null : store.buildFilenameParseFromLayout({
        delimiter: elements.filenameDelimiterInput.value,
        sourceLiteral: elements.sourceLiteralInput.value.trim(),
        sourcePosition: elements.sourcePositionInput.value,
        sourceIdPosition: elements.sourceIdPositionInput.value,
        sourceIdFormat: elements.sourceIdFormatInput.value,
        creatorMode: elements.creatorModeInput.value
      });
      const updated = store.normalizeSource({
        id: nextId,
        name,
        scopeMode,
        namePrefix: elements.sourcePrefixInput.value.trim(),
        sourceTag: elements.sourceTagInput.value.trim(),
        addAcknowledgementTag: elements.addAcknowledgementTagInput.checked,
        filenameParse: layout,
        urlTemplates: {
          vector: elements.urlTemplateVectorInput.value.trim(),
          photo: elements.urlTemplatePhotoInput.value.trim(),
          default: elements.urlTemplateDefaultInput.value.trim()
        },
        notesTemplate: elements.notesTemplateInput.value.trim(),
        match: {
          pattern: elements.sourcePatternInput.value.trim(),
          flags: elements.sourceFlagsInput.value.trim() || "i"
        }
      });
      const index = draftConfig.sources.findIndex((source) => source.id === selectedSourceId);
      if (index === -1) return;
      draftConfig.sources[index] = updated;
      if (selectedSourceId !== updated.id) {
        if (draftConfig.lastSelectedSourceId === selectedSourceId) {
          draftConfig.lastSelectedSourceId = updated.id;
        }
        selectedSourceId = updated.id;
      }
      markDirty();
      renderSourceList();
    }

    function fillEditor(source) {
      if (!source) {
        elements.sourceNameInput.value = "";
        elements.sourceScopeInput.value = "filename";
        elements.sourcePrefixInput.value = "";
        elements.sourceTagInput.value = "";
        elements.addAcknowledgementTagInput.checked = false;
        elements.filenameDelimiterInput.value = "_";
        elements.sourceLiteralInput.value = "";
        elements.sourcePositionInput.value = "none";
        elements.sourceIdPositionInput.value = "none";
        elements.sourceIdFormatInput.value = "numeric";
        elements.creatorModeInput.value = "none";
        elements.urlTemplateVectorInput.value = "";
        elements.urlTemplatePhotoInput.value = "";
        elements.urlTemplateDefaultInput.value = "";
        elements.notesTemplateInput.value = store.DEFAULT_NOTES_TEMPLATE;
        elements.sourcePatternInput.value = "";
        elements.sourceFlagsInput.value = "i";
        return;
      }

      const layout = store.describeFilenameParse(source.filenameParse);
      elements.sourceNameInput.value = source.name || "";
      elements.sourceScopeInput.value = source.scopeMode === "folder" ? "folder" : "filename";
      elements.sourcePrefixInput.value = source.namePrefix || "";
      elements.sourceTagInput.value = source.sourceTag || "";
      elements.addAcknowledgementTagInput.checked = Boolean(source.addAcknowledgementTag);
      elements.filenameDelimiterInput.value = layout.delimiter || "_";
      elements.sourceLiteralInput.value = layout.sourceLiteral || "";
      elements.sourcePositionInput.value = layout.sourcePosition || "none";
      elements.sourceIdPositionInput.value = layout.sourceIdPosition || "none";
      elements.sourceIdFormatInput.value = layout.sourceIdFormat || "numeric";
      elements.creatorModeInput.value = layout.creatorMode || "none";
      elements.urlTemplateVectorInput.value = (source.urlTemplates && source.urlTemplates.vector) || "";
      elements.urlTemplatePhotoInput.value = (source.urlTemplates && source.urlTemplates.photo) || "";
      elements.urlTemplateDefaultInput.value = (source.urlTemplates && source.urlTemplates.default) || "";
      elements.notesTemplateInput.value = source.notesTemplate || store.DEFAULT_NOTES_TEMPLATE;
      elements.sourcePatternInput.value = (source.match && source.match.pattern) || "";
      elements.sourceFlagsInput.value = (source.match && source.match.flags) || "i";
    }

    function renderSourceList() {
      elements.sourceList.innerHTML = draftConfig.sources.map((source) => `
        <button type="button" class="source-list-item${source.id === selectedSourceId ? " active" : ""}" data-source-id="${escapeHtml(source.id)}">
          <span class="source-list-name">${escapeHtml(source.name)}</span>
          <span class="source-list-tag">${escapeHtml(source.sourceTag)}</span>
        </button>
      `).join("");

      for (const button of elements.sourceList.querySelectorAll("[data-source-id]")) {
        button.addEventListener("click", () => {
          readEditorIntoDraft();
          selectedSourceId = button.getAttribute("data-source-id");
          renderSourceList();
          fillEditor(getSelectedSource());
          setSettingsStatus("", "");
        });
      }
    }

    function renderSourceTagOptions() {
      elements.sourceTagOptions.innerHTML = sourceTags
        .map((tag) => `<option value="${escapeHtml(tag)}"></option>`)
        .join("");
    }

    async function loadSourceTags() {
      if (!window.eagle || !eagle.tag || typeof eagle.tag.get !== "function") {
        sourceTags = ["source:vecteezy", "source:unsplash"];
        renderSourceTagOptions();
        return;
      }
      try {
        const tags = await eagle.tag.get();
        sourceTags = (tags || [])
          .map((tag) => String(tag.name || tag).trim())
          .filter((tag) => /^source:/i.test(tag))
          .sort((a, b) => a.localeCompare(b));
        if (!sourceTags.length) sourceTags = ["source:vecteezy", "source:unsplash"];
      } catch (error) {
        sourceTags = ["source:vecteezy", "source:unsplash"];
      }
      renderSourceTagOptions();
    }

    function runPatternTest() {
      readEditorIntoDraft();
      const source = getSelectedSource();
      if (!source) return;
      const sampleName = elements.patternSampleInput.value.trim();
      const result = store.testSourcePattern(source, sampleName);
      if (result.errors.length) {
        elements.patternTestResult.textContent = result.errors.join(" ");
        elements.patternTestResult.className = "pattern-test-result error";
        return;
      }
      elements.patternTestResult.className = "pattern-test-result ok";
      elements.patternTestResult.textContent = [
        `Matches: ${result.matches ? "yes" : "no"}`,
        `sourceId: ${result.parsed && result.parsed.sourceId ? result.parsed.sourceId : "none"}`,
        `creator: ${result.parsed && result.parsed.creator ? result.parsed.creator : "none"}`,
        `sourceURL: ${result.sourceUrl || "none"}`,
        result.parseIssues && result.parseIssues.length ? `issues: ${result.parseIssues.join(", ")}` : null,
        `Asset id: ${result.assetId || "none"}`,
        `Clean name: ${result.strippedName || "(empty)"}`,
        result.changedName ? "Name would change" : "Name unchanged"
      ].filter(Boolean).join(" · ");
    }

    function addSource() {
      readEditorIntoDraft();
      const next = store.normalizeSource({
        id: `source-${Date.now()}`,
        name: "New Source",
        scopeMode: "folder",
        sourceTag: "source:new-source",
        namePrefix: "",
        filenameParse: null,
        urlTemplates: {},
        notesTemplate: store.DEFAULT_NOTES_TEMPLATE,
        match: { pattern: "", flags: "i" }
      });
      draftConfig.sources.push(next);
      selectedSourceId = next.id;
      dirty = true;
      renderSourceList();
      fillEditor(next);
      setSettingsStatus("Added a new source. Update its fields, then save.", "");
    }

    function deleteSource() {
      if (draftConfig.sources.length <= 1) {
        setSettingsStatus("At least one source is required.", "error");
        return;
      }
      readEditorIntoDraft();
      draftConfig.sources = draftConfig.sources.filter((source) => source.id !== selectedSourceId);
      selectedSourceId = draftConfig.sources[0].id;
      dirty = true;
      renderSourceList();
      fillEditor(getSelectedSource());
      setSettingsStatus("Source removed from draft. Save to persist.", "");
    }

    async function save() {
      readEditorIntoDraft();
      readDestinationsIntoDraft();
      readAcknowledgementTagIntoDraft();
      const result = store.validateConfig(draftConfig);
      if (result.errors.length) {
        setSettingsStatus(result.errors.join(" "), "error");
        return;
      }
      draftConfig = store.cloneConfig(result.normalized);
      try {
        const pluginPath = typeof options.getPluginPath === "function" ? options.getPluginPath() : options.pluginPath;
        if (pluginPath) {
          await store.saveConfig(pluginPath, draftConfig);
        } else {
          store.setConfig(draftConfig);
        }
        dirty = false;
        setSettingsStatus("Settings saved.", "ok");
        onSaved(draftConfig);
      } catch (error) {
        setSettingsStatus(error.message || String(error), "error");
      }
    }

    function close() {
      if (dirty) {
        const confirmed = window.confirm("Discard unsaved settings changes?");
        if (!confirmed) return;
      }
      draftConfig = store.getConfig();
      dirty = false;
      onClose();
    }

    function open(config) {
      draftConfig = store.cloneConfig(config || store.getConfig());
      if (!draftConfig.destinations) {
        draftConfig.destinations = store.cloneDestinations(store.DEFAULT_DESTINATIONS);
      }
      selectedSourceId = draftConfig.lastSelectedSourceId || (draftConfig.sources[0] && draftConfig.sources[0].id);
      dirty = false;
      hideAllDestinationLists();
      renderSourceList();
      fillEditor(getSelectedSource());
      fillDestinationInputs();
      fillAcknowledgementTagInput();
      setSettingsStatus("", "");
      loadSourceTags();
      loadFolderOptions();
    }

    const dirtyInputs = [
      elements.acknowledgementTagInput,
      elements.sourceScopeInput,
      elements.sourceNameInput,
      elements.sourcePrefixInput,
      elements.sourceTagInput,
      elements.addAcknowledgementTagInput,
      elements.filenameDelimiterInput,
      elements.sourceLiteralInput,
      elements.sourcePositionInput,
      elements.sourceIdPositionInput,
      elements.sourceIdFormatInput,
      elements.creatorModeInput,
      elements.urlTemplateVectorInput,
      elements.urlTemplatePhotoInput,
      elements.urlTemplateDefaultInput,
      elements.notesTemplateInput,
      elements.sourcePatternInput,
      elements.sourceFlagsInput
    ];
    for (const input of dirtyInputs) {
      input.addEventListener("input", markDirty);
      input.addEventListener("change", markDirty);
    }
    elements.addSourceBtn.addEventListener("click", addSource);
    elements.deleteSourceBtn.addEventListener("click", deleteSource);
    elements.testPatternBtn.addEventListener("click", runPatternTest);
    elements.settingsSaveBtn.addEventListener("click", () => {
      save().catch((error) => setSettingsStatus(error.message || String(error), "error"));
    });
    elements.settingsBackBtn.addEventListener("click", close);
    bindDestinationPicker("vector", elements.vectorDestinationInput, elements.vectorDestinationList);
    bindDestinationPicker("photo", elements.photoDestinationInput, elements.photoDestinationList);
    document.addEventListener("click", (event) => {
      if (event.target.closest(".typeahead-field")) return;
      hideAllDestinationLists();
    });

    return {
      open,
      close,
      save,
      getConfig: () => store.cloneConfig(draftConfig)
    };
  }

  root.StockAssetCleanupSettingsUi = { createSettingsController };
})(typeof globalThis !== "undefined" ? globalThis : window);
