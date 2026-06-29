(function attachSettingsStore(root) {
  const CONFIG_VERSION = 4;
  const DEFAULT_VECTOR_DESTINATION = {
    folderId: "MQPHWE550BLSB",
    folderName: "/Resources/Stock Vectors/"
  };
  const DEFAULT_PHOTO_DESTINATION = {
    folderId: "MQPHW66WZ78GG",
    folderName: "/Resources/Stock Photos/"
  };
  const DEFAULT_DESTINATIONS = {
    vector: DEFAULT_VECTOR_DESTINATION,
    photo: DEFAULT_PHOTO_DESTINATION
  };
  const SETTINGS_FILENAME = "settings.json";
  const DEFAULT_NOTES_TEMPLATE = "sourceID: {sourceId}\ncreator: {creator}\nsourceURL: {sourceUrl}";
  const DEFAULT_ACKNOWLEDGEMENT_TAG = "acknowledgement-required";
  const VALID_SEGMENT_FIELDS = new Set(["source", "sourceId", "creator", "slug"]);
  const VALID_SEGMENT_FORMATS = new Set(["numeric", "alphanumeric", "lowercase", "unsplashId", "any"]);

  const DEFAULT_VECTEEZY_SOURCE = {
    id: "vecteezy",
    name: "Vecteezy",
    sourceTag: "source:vecteezy",
    namePrefix: "vecteezy_",
    filenameParse: {
      delimiter: "_",
      segments: [
        { field: "source", position: 0, literal: "vecteezy" },
        { field: "slug", position: 1, through: -2 },
        { field: "sourceId", position: -1, format: "numeric" }
      ]
    },
    urlTemplates: {
      vector: "https://www.vecteezy.com/vector-art/{sourceId}",
      photo: "https://www.vecteezy.com/photo/{sourceId}"
    },
    notesTemplate: DEFAULT_NOTES_TEMPLATE,
    match: {
      pattern: "(?:^|_)vecteezy_([a-z0-9_]+?)_(\\d{5,})(?:_|$)",
      flags: "i"
    }
  };

  const DEFAULT_UNSPLASH_SOURCE = {
    id: "unsplash",
    name: "Unsplash",
    sourceTag: "source:unsplash",
    namePrefix: "",
    filenameParse: {
      delimiter: "-",
      segments: [
        { field: "creator", position: 0, through: -3, format: "lowercase" },
        { field: "sourceId", position: -2, format: "unsplashId" },
        { field: "source", position: -1, literal: "unsplash" }
      ]
    },
    urlTemplates: {
      default: "https://unsplash.com/photos/{sourceId}"
    },
    notesTemplate: DEFAULT_NOTES_TEMPLATE,
    match: {}
  };

  const DEFAULT_CONFIG = {
    configVersion: CONFIG_VERSION,
    acknowledgementTag: DEFAULT_ACKNOWLEDGEMENT_TAG,
    destinations: cloneDestinations(DEFAULT_DESTINATIONS),
    sources: [DEFAULT_VECTEEZY_SOURCE, DEFAULT_UNSPLASH_SOURCE],
    lastSelectedSourceId: "vecteezy"
  };

  function cloneDestinations(destinations) {
    return JSON.parse(JSON.stringify(destinations || DEFAULT_DESTINATIONS));
  }

  function normalizeDestination(input, fallback) {
    const base = fallback || DEFAULT_VECTOR_DESTINATION;
    const value = input && typeof input === "object" ? input : {};
    return {
      folderId: String(value.folderId || base.folderId || "").trim(),
      folderName: String(value.folderName || base.folderName || "").trim()
    };
  }

  function normalizeDestinations(input) {
    const value = input && typeof input === "object" ? input : {};
    return {
      vector: normalizeDestination(value.vector, DEFAULT_VECTOR_DESTINATION),
      photo: normalizeDestination(value.photo, DEFAULT_PHOTO_DESTINATION)
    };
  }

  function migrateConfig(config) {
    const input = config && typeof config === "object" ? config : {};
    const version = Number(input.configVersion) || 0;
    const next = { ...input };
    if (version < 3) {
      next.destinations = normalizeDestinations(DEFAULT_DESTINATIONS);
    }
    if (version < 4) {
      next.acknowledgementTag = DEFAULT_ACKNOWLEDGEMENT_TAG;
    }
    next.configVersion = CONFIG_VERSION;
    return next;
  }

  let memoryConfig = cloneConfig(DEFAULT_CONFIG);

  function cloneConfig(config) {
    return JSON.parse(JSON.stringify(config));
  }

  function slugifyId(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "source";
  }

  function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function normalizeSegment(segment) {
    const input = segment && typeof segment === "object" ? segment : {};
    const field = String(input.field || "").trim();
    const position = input.position === "middle" ? "middle" : Number(input.position);
    const through = input.through === undefined || input.through === null || input.through === ""
      ? null
      : Number(input.through);
    const literal = input.literal === undefined || input.literal === null
      ? null
      : String(input.literal).trim();
    const format = String(input.format || "any").trim().toLowerCase() || "any";
    const normalized = { field, position };
    if (through !== null && !Number.isNaN(through)) normalized.through = through;
    if (literal) normalized.literal = literal;
    if (format && format !== "any") normalized.format = format;
    return normalized;
  }

  function normalizeFilenameParse(input) {
    if (!input || typeof input !== "object") return null;
    const delimiter = String(input.delimiter || "_").trim() || "_";
    const segments = Array.isArray(input.segments)
      ? input.segments.map(normalizeSegment).filter((segment) => segment.field)
      : [];
    if (!segments.length) return null;
    return { delimiter, segments };
  }

  function normalizeUrlTemplates(input) {
    const templates = input && typeof input === "object" ? input : {};
    const next = {};
    for (const key of ["vector", "photo", "default"]) {
      const value = String(templates[key] || "").trim();
      if (value) next[key] = value;
    }
    return next;
  }

  function normalizeSource(source) {
    const input = source || {};
    const id = String(input.id || slugifyId(input.name)).trim() || "source";
    const name = String(input.name || id).trim() || id;
    const sourceTag = String(input.sourceTag || "").trim();
    const namePrefix = String(input.namePrefix ?? "").trim();
    const scopeMode = input.scopeMode === "folder" ? "folder" : "filename";
    const match = input.match && typeof input.match === "object" ? input.match : {};
    const pattern = String(match.pattern || "").trim();
    const flags = String(match.flags || "i").trim() || "i";
    const filenameParse = scopeMode === "folder" ? null : normalizeFilenameParse(input.filenameParse);
    const urlTemplates = normalizeUrlTemplates(input.urlTemplates);
    const notesTemplate = String(input.notesTemplate || DEFAULT_NOTES_TEMPLATE).trim() || DEFAULT_NOTES_TEMPLATE;
    const addAcknowledgementTag = Boolean(input.addAcknowledgementTag);
    return {
      id,
      name,
      sourceTag,
      namePrefix,
      scopeMode,
      filenameParse,
      urlTemplates,
      notesTemplate,
      addAcknowledgementTag,
      match: pattern ? { pattern, flags } : {}
    };
  }

  function isFolderScopedSource(source) {
    return normalizeSource(source).scopeMode === "folder";
  }

  function normalizeConfig(config) {
    const migrated = migrateConfig(config);
    const input = migrated && typeof migrated === "object" ? migrated : {};
    const sources = Array.isArray(input.sources) && input.sources.length > 0
      ? input.sources.map(normalizeSource)
      : [normalizeSource(DEFAULT_VECTEEZY_SOURCE)];
    const sourceIds = new Set(sources.map((source) => source.id));
    const lastSelectedSourceId = sourceIds.has(input.lastSelectedSourceId)
      ? input.lastSelectedSourceId
      : sources[0].id;
    return {
      configVersion: CONFIG_VERSION,
      acknowledgementTag: String(input.acknowledgementTag || DEFAULT_ACKNOWLEDGEMENT_TAG).trim() || DEFAULT_ACKNOWLEDGEMENT_TAG,
      destinations: normalizeDestinations(input.destinations),
      sources,
      lastSelectedSourceId
    };
  }

  function validateDestinations(destinations) {
    const normalized = normalizeDestinations(destinations);
    const errors = [];
    for (const mode of ["vector", "photo"]) {
      const destination = normalized[mode];
      const label = mode === "vector" ? "Vector destination" : "Photo destination";
      if (!destination.folderId) errors.push(`${label}: folder ID is required.`);
      if (!destination.folderName) errors.push(`${label}: folder name is required.`);
    }
    return { normalized, errors };
  }

  function validateSegment(segment, index) {
    const errors = [];
    const label = `Segment ${index + 1}`;
    if (!VALID_SEGMENT_FIELDS.has(segment.field)) {
      errors.push(`${label}: field must be one of source, sourceId, creator, slug.`);
    }
    if (segment.position === "middle") {
      if (segment.field !== "slug" && segment.field !== "creator") {
        errors.push(`${label}: middle position is only supported for slug or creator.`);
      }
    } else if (Number.isNaN(Number(segment.position))) {
      errors.push(`${label}: position must be a number or "middle".`);
    }
    if (segment.through !== undefined && Number.isNaN(Number(segment.through))) {
      errors.push(`${label}: through must be a number.`);
    }
    if (segment.format && !VALID_SEGMENT_FORMATS.has(segment.format)) {
      errors.push(`${label}: format must be numeric, alphanumeric, or any.`);
    }
    return errors;
  }

  function validateSource(source) {
    const normalized = normalizeSource(source);
    const errors = [];
    if (!normalized.name) errors.push("Source name is required.");
    if (!normalized.sourceTag) errors.push("Source tag is required.");
    else if (!/^source:/i.test(normalized.sourceTag)) errors.push('Source tag must start with "source:".');
    if (normalized.scopeMode !== "folder" && !normalized.namePrefix && !normalized.filenameParse) {
      errors.push("Name prefix or filename layout is required unless scope is set to Folder.");
    }
    if (normalized.filenameParse) {
      for (let index = 0; index < normalized.filenameParse.segments.length; index += 1) {
        errors.push(...validateSegment(normalized.filenameParse.segments[index], index));
      }
    }
    if (normalized.match.pattern) {
      try {
        // eslint-disable-next-line no-new
        new RegExp(normalized.match.pattern, normalized.match.flags || "i");
      } catch (error) {
        errors.push(`Match pattern is invalid: ${error.message}`);
      }
    }
    return { normalized, errors };
  }

  function validateConfig(config) {
    const normalized = normalizeConfig(config);
    const errors = [];
    const destinationResult = validateDestinations(normalized.destinations);
    errors.push(...destinationResult.errors);
    if (!normalized.acknowledgementTag) {
      errors.push("Creator acknowledgement tag is required.");
    }
    const ids = new Set();
    for (const source of normalized.sources) {
      const result = validateSource(source);
      errors.push(...result.errors.map((message) => `${source.name || source.id}: ${message}`));
      if (source.addAcknowledgementTag && !normalized.acknowledgementTag) {
        errors.push(`${source.name || source.id}: creator acknowledgement tag must be set globally before enabling per-source apply.`);
      }
      if (ids.has(source.id)) errors.push(`Duplicate source id "${source.id}".`);
      ids.add(source.id);
    }
    return { normalized, errors };
  }

  function getSettingsPath(pluginPath) {
    if (!pluginPath) return null;
    if (typeof require === "undefined") return null;
    const path = require("path");
    return path.join(pluginPath, SETTINGS_FILENAME);
  }

  function readConfigFromDisk(pluginPath) {
    const settingsPath = getSettingsPath(pluginPath);
    if (!settingsPath || typeof require === "undefined") return null;
    const fs = require("fs");
    if (!fs.existsSync(settingsPath)) return null;
    const raw = fs.readFileSync(settingsPath, "utf8");
    return normalizeConfig(JSON.parse(raw));
  }

  function writeConfigToDisk(pluginPath, config) {
    const settingsPath = getSettingsPath(pluginPath);
    if (!settingsPath || typeof require === "undefined") return false;
    const fs = require("fs");
    fs.writeFileSync(settingsPath, `${JSON.stringify(normalizeConfig(config), null, 2)}\n`, "utf8");
    return true;
  }

  function getDefaultConfig() {
    return cloneConfig(DEFAULT_CONFIG);
  }

  function getDefaultSource() {
    return normalizeSource(DEFAULT_VECTEEZY_SOURCE);
  }

  function getDefaultUnsplashSource() {
    return normalizeSource(DEFAULT_UNSPLASH_SOURCE);
  }

  function getConfig() {
    return cloneConfig(memoryConfig);
  }

  function setConfig(config) {
    const result = validateConfig(config);
    if (result.errors.length > 0) {
      throw new Error(result.errors.join(" "));
    }
    memoryConfig = cloneConfig(result.normalized);
    return getConfig();
  }

  async function loadConfig(pluginPath) {
    const diskConfig = readConfigFromDisk(pluginPath);
    memoryConfig = diskConfig ? cloneConfig(diskConfig) : getDefaultConfig();
    return getConfig();
  }

  async function saveConfig(pluginPath, config) {
    const next = setConfig(config);
    writeConfigToDisk(pluginPath, next);
    return next;
  }

  function getSourceById(config, sourceId) {
    const normalized = normalizeConfig(config || memoryConfig);
    return normalized.sources.find((source) => source.id === sourceId) || normalized.sources[0] || getDefaultSource();
  }

  function buildFilenameParseFromLayout(layout) {
    const input = layout || {};
    const delimiter = String(input.delimiter || "_").trim() || "_";
    const segments = [];
    const sourceLiteral = String(input.sourceLiteral || "").trim();
    const sourcePosition = String(input.sourcePosition || "none");
    const sourceIdPosition = String(input.sourceIdPosition || "none");
    const sourceIdFormat = String(input.sourceIdFormat || "numeric").trim() || "numeric";
    const creatorMode = String(input.creatorMode || "none");

    if (sourcePosition === "first" && sourceLiteral) {
      segments.push({ field: "source", position: 0, literal: sourceLiteral });
    } else if (sourcePosition === "last" && sourceLiteral) {
      segments.push({ field: "source", position: -1, literal: sourceLiteral });
    }

    if (creatorMode === "prefix") {
      segments.push({ field: "creator", position: 0, through: -3 });
    } else if (creatorMode === "first") {
      segments.push({ field: "creator", position: 0 });
    }

    if (sourceIdPosition === "first") {
      segments.push({ field: "sourceId", position: creatorMode === "first" ? 1 : 0, format: sourceIdFormat });
    } else if (sourceIdPosition === "last") {
      segments.push({ field: "sourceId", position: -1, format: sourceIdFormat });
    } else if (sourceIdPosition === "beforeSource") {
      segments.push({ field: "sourceId", position: -2, format: sourceIdFormat });
    }

    if (sourcePosition === "first" && sourceIdPosition === "last" && creatorMode === "none") {
      segments.push({ field: "slug", position: 1, through: -2 });
    }

    if (!segments.length) return null;
    return { delimiter, segments };
  }

  function describeFilenameParse(filenameParse) {
    const parsed = normalizeFilenameParse(filenameParse);
    if (!parsed) {
      return {
        delimiter: "_",
        sourceLiteral: "",
        sourcePosition: "none",
        sourceIdPosition: "none",
        sourceIdFormat: "numeric",
        creatorMode: "none"
      };
    }

    const layout = {
      delimiter: parsed.delimiter,
      sourceLiteral: "",
      sourcePosition: "none",
      sourceIdPosition: "none",
      sourceIdFormat: "numeric",
      creatorMode: "none"
    };

    for (const segment of parsed.segments) {
      if (segment.field === "source" && segment.literal) {
        layout.sourceLiteral = segment.literal;
        layout.sourcePosition = segment.position === -1 ? "last" : "first";
      }
      if (segment.field === "sourceId") {
        layout.sourceIdFormat = segment.format || "any";
        if (segment.position === -2) layout.sourceIdPosition = "beforeSource";
        else if (segment.position === -1) layout.sourceIdPosition = "last";
        else layout.sourceIdPosition = "first";
      }
      if (segment.field === "creator") {
        layout.creatorMode = segment.through === -3 ? "prefix" : "first";
      }
    }

    return layout;
  }

  function testSourcePattern(source, sampleName) {
    const core = root.StockAssetCleanupCore;
    if (!core) {
      return { errors: ["Cleanup core is not loaded."], matches: false };
    }
    const result = validateSource(source);
    if (result.errors.length > 0) {
      return { errors: result.errors, matches: false };
    }
    const item = { name: sampleName, filePath: "", tags: [] };
    const parsed = core.parseFilename(sampleName, result.normalized);
    const assetId = core.extractAssetId(sampleName, result.normalized);
    const stripped = core.buildCleanName(sampleName, result.normalized);
    const matches = core.matchesSource(item, result.normalized, { name: "" });
    const sourceUrl = parsed.matches ? core.buildSourceUrl(result.normalized, "vector", parsed) : "";
    return {
      errors: [],
      matches,
      assetId,
      parsed,
      sourceUrl,
      strippedName: stripped,
      changedName: stripped !== String(sampleName || ""),
      parseIssues: parsed.issues || []
    };
  }

  const api = {
    CONFIG_VERSION,
    SETTINGS_FILENAME,
    DEFAULT_NOTES_TEMPLATE,
    DEFAULT_ACKNOWLEDGEMENT_TAG,
    DEFAULT_VECTOR_DESTINATION,
    DEFAULT_PHOTO_DESTINATION,
    DEFAULT_DESTINATIONS,
    DEFAULT_VECTEEZY_SOURCE,
    DEFAULT_UNSPLASH_SOURCE,
    DEFAULT_CONFIG,
    cloneConfig,
    cloneDestinations,
    slugifyId,
    escapeRegex,
    normalizeSource,
    normalizeConfig,
    normalizeDestinations,
    isFolderScopedSource,
    normalizeFilenameParse,
    validateSource,
    validateDestinations,
    validateConfig,
    getDefaultConfig,
    getDefaultSource,
    getDefaultUnsplashSource,
    getConfig,
    setConfig,
    loadConfig,
    saveConfig,
    getSourceById,
    buildFilenameParseFromLayout,
    describeFilenameParse,
    testSourcePattern
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.StockAssetCleanupSettings = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
