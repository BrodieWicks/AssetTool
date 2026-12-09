import React, { useEffect, useRef, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Keyboard,
  BackHandler,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { randomUUID } from "expo-crypto";
import * as Location from "expo-location";
import {
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from "expo-audio";
import { Badge, Button, Field, colors, styles } from "./src/components";
import {
  DEMO_ORG,
  draftSummary,
  mockSuggestion,
  newInspection,
  newObservation,
  reviewObservation,
  templates,
  type Evidence,
  type Inspection,
  type Observation,
  type Location as EvidenceLocation,
} from "./src/domain";
import { syntheticInspection } from "./src/synthetic";
import { openLocalStore } from "./src/storage";
import type { LocalRecord, LocalStore } from "./src/storage.types";
import {
  readBytes,
  retainFile,
  resizePhoto,
  sha256,
  exportReport,
  writeBytes,
  resolveFileUri,
  retainedUri,
  validatePhoto,
} from "./src/files";
import { apiRequest, liveMode, supabase, recoveryIntent } from "./src/supabase";
import PasswordRecovery from "./src/PasswordRecovery";
import { blobBytes } from "./src/blobBytes";
import {
  processingFailure,
  type ProcessingStage,
} from "./src/processingDiagnostics";
import { supabaseTransport, syncInspection } from "./src/sync";
import { pullInspections } from "./src/pullInspections";
import { importLocalInspection, mockWorkspaceScope } from "./src/localImport";
import {
  inspectLocalHistory,
  type LocalDiagnostics,
} from "./src/localDiagnostics";
import CaptureCamera from "./src/CaptureCamera";
import { draftGroups } from "./src/report";
import { persistPhoto, recoverPhotos } from "./src/photoCapture";
import { deviceReading, recentLocation } from "./src/captureLocation";
import { prepareInspection } from "./src/preparation";
import Admin from "./src/Admin";
import ReportBranding from "./src/ReportBranding";
import ReportControls from "./src/ReportControls";
import { blankFinding, blankDetails } from "./src/reportSettings";
import CaptureDock from "./src/CaptureDock";
import {
  hasCaptureContent,
  carryCaptureLabels,
  amendCapture,
} from "./src/captureWorkflow";
import * as Haptics from "expo-haptics";
import {
  getWorkspaceContext,
  setWorkspaceContext,
} from "./src/workspaceContext";

function AudioEvidence({
  uri,
  disabled = false,
}: {
  uri: string;
  disabled?: boolean;
}) {
  const player = useAudioPlayer(resolveFileUri(uri));
  return (
    <Button
      title="Play voice note"
      disabled={disabled}
      secondary
      onPress={() => {
        void player.seekTo(0);
        player.play();
      }}
    />
  );
}
function Workspace() {
  const wide = useWindowDimensions().width >= 900;
  const [page, setPage] = useState<
    "inspections" | "capture" | "report" | "admin" | "branding"
  >("inspections");
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [current, setCurrent] = useState<Inspection | null>(null);
  const currentRef = useRef<Inspection | null>(null);
  const captureScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Observation | null>(null);
  const draftRef = useRef<Observation | null>(null);
  const captureLabels = useRef(carryCaptureLabels());
  const [preview, setPreview] = useState<Evidence | null>(null);
  const [captureFeedback, setCaptureFeedback] = useState("");
  const [voiceActive, setVoiceActive] = useState(false);
  const [voicePreparing, setVoicePreparing] = useState(false);
  const voiceLock = useRef(false);
  const voiceSaving = useRef(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const stoppedVoice = useRef<Evidence | null>(null);
  const voiceSource = useRef<{ uri: string; seconds: number } | null>(null);
  const [message, setMessage] = useState("");
  const [saveState, setSaveState] = useState("Opening local workspace…");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [availableTemplates, setAvailableTemplates] = useState<
    {
      id: string;
      name: string;
      configuration?: { brand?: string; reportTitle?: string };
    }[]
  >([...templates]);
  const locationCache = useRef<EvidenceLocation | null>(null);
  const photoIO = {
    retain: retainFile,
    read: readBytes,
    hash: sha256,
    validate: validatePhoto,
  };
  const [progress, setProgress] = useState("");
  const [costReview, setCostReview] = useState<{
    quote: any;
    targetId?: string;
    updatedAt: string;
  } | null>(null);
  const acceptedQuote = useRef<{
    fingerprint: string;
    updatedAt: string;
    targetId?: string;
  } | null>(null);
  const [camera, setCamera] = useState(false);
  const [userId, setUserId] = useState(liveMode ? "" : "demo");
  const [memberships, setMemberships] = useState<
    { organisation_id: string; role: string }[]
  >([]);
  const [org, setOrg] = useState(DEMO_ORG);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [store, setStore] = useState<LocalStore | null>(null);
  const [importCandidates, setImportCandidates] = useState<
    LocalRecord[] | null
  >(null);
  const [importSelection, setImportSelection] = useState<string[]>([]);
  const importLock = useRef(false);
  const processingLock = useRef(false);
  const [importScope, setImportScope] = useState(mockWorkspaceScope);
  const [localDiagnostics, setLocalDiagnostics] =
    useState<LocalDiagnostics | null>(null);
  const storeRef = useRef<LocalStore | null>(null);
  const saveFailure = useRef<unknown>(null);
  const writes = useRef(Promise.resolve());
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder);
  const recordingTarget = useRef<{
    inspectionId: string;
    observationId: string;
    timestamp: string;
  } | null>(null);
  const authUser = useRef("");
  const observation =
    draft || current?.observations.find((o) => o.id === selected);
  const admin =
    !liveMode ||
    memberships.find((m) => m.organisation_id === org)?.role === "admin";
  const editor =
    !liveMode ||
    ["admin", "inspector"].includes(
      memberships.find((m) => m.organisation_id === org)?.role || "",
    );
  const errorMessage = (e: unknown) =>
    setMessage(
      e instanceof Error
        ? e.message
        : "Operation failed. Your saved evidence remains on this device.",
    );
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const update = async (id: string | undefined) => {
      if (!active || authUser.current === (id || "")) return;
      authUser.current = id || "";
      setUserId(id || "");
      setCurrent(null);
      currentRef.current = null;
      setRecords([]);
      setStore(null);
      storeRef.current = null;
      if (id) {
        const cached = await getWorkspaceContext(id).catch(() => null);
        if (active && authUser.current === id && cached) {
          setMemberships(cached.memberships);
          setOrg(cached.organisationId);
        }
        const { data, error } = await supabase!
          .from("organisation_members")
          .select("organisation_id,role")
          .eq("user_id", id);
        if (error) {
          setMessage(
            "Organisation access could not be refreshed. Previously authorised offline capture remains available; synchronisation requires a valid server session.",
          );
          return;
        }
        if (active && authUser.current === id) {
          setMemberships(data || []);
          if (data?.[0]) {
            const selectedOrg = data.some(
              (m) => m.organisation_id === cached?.organisationId,
            )
              ? cached!.organisationId
              : data[0].organisation_id;
            setOrg(selectedOrg);
            await setWorkspaceContext(id, {
              memberships: data,
              organisationId: selectedOrg,
            }).catch(errorMessage);
          }
        }
      } else setMemberships([]);
    };
    void supabase.auth
      .getSession()
      .then(({ data }) => update(data.session?.user.id));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => void update(session?.user.id), 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    let active = true;
    if (!userId) return;
    setCurrent(null);
    currentRef.current = null;
    setStore(null);
    storeRef.current = null;
    setRecords([]);
    setImportCandidates(null);
    setImportSelection([]);
    setImportScope(mockWorkspaceScope);
    setLocalDiagnostics(null);
    void openLocalStore(`${userId}-${org}`)
      .then(async (local) => {
        if (!active) return;
        setStore(local);
        storeRef.current = local;
        const recoveryFailures = await recoverPhotos(local, photoIO);
        if (!active) return;
        if (recoveryFailures.length)
          setMessage(
            recoveryFailures.length +
              " interrupted photo capture(s) need recovery. Use Retry captured photos.",
          );
        setRecords(await local.list());
        setSaveState("All changes saved on this device");
      })
      .catch(errorMessage);
    return () => {
      active = false;
    };
  }, [userId, org]);
  useEffect(() => {
    if (
      liveMode &&
      userId &&
      memberships.some((m) => m.organisation_id === org)
    )
      void setWorkspaceContext(userId, {
        memberships,
        organisationId: org,
      }).catch(errorMessage);
  }, [userId, org, memberships]);
  useEffect(() => {
    if (recording.isRecording && recording.durationMillis >= 600000)
      void stopRecording();
  }, [recording.durationMillis]);
  useEffect(() => {
    if (!supabase || !userId) return;
    void supabase
      .from("inspection_templates")
      .select("id,name,configuration")
      .or(`organisation_id.is.null,organisation_id.eq.${org}`)
      .then(({ data, error }) => {
        if (error) errorMessage(error);
        else if (data) setAvailableTemplates(data);
      });
  }, [userId, org]);
  useEffect(() => {
    if (page === "capture")
      captureScroll.current?.scrollTo({ y: 0, animated: false });
  }, [page, editing, selected]);
  function save(next: Inspection) {
    if (!store) return;
    const previous = currentRef.current;
    if (
      previous?.reportDetails?.reviewedAt &&
      next.reportDetails?.reviewedAt === previous.reportDetails.reviewedAt &&
      JSON.stringify({
        ...previous,
        status: next.status,
        updatedAt: next.updatedAt,
      }) !== JSON.stringify(next)
    )
      next = {
        ...next,
        reportDetails: { ...next.reportDetails, reviewedAt: null },
      };
    const updated = { ...next, updatedAt: new Date().toISOString() };
    currentRef.current = updated;
    setCurrent(updated);
    setSaveState("Saving on this device…");
    writes.current = writes.current
      .then(async () => {
        await store.save(updated);
        saveFailure.current = null;
        const savedRecords = await store.list();
        if (storeRef.current === store) {
          setRecords(savedRecords);
          setSaveState("All changes saved on this device");
        }
      })
      .catch((e) => {
        saveFailure.current = e;
        setSaveState("Save failed — keep this screen open");
        errorMessage(e);
      });
  }
  async function flushWrites() {
    await writes.current;
    if (saveFailure.current) throw saveFailure.current;
  }
  function updateInspection(patch: Partial<Inspection>) {
    if (currentRef.current) {
      const next = { ...currentRef.current, ...patch };
      if (
        !patch.reportDetails?.reviewedAt &&
        currentRef.current.reportDetails?.reviewedAt
      )
        next.reportDetails = {
          ...currentRef.current.reportDetails,
          ...patch.reportDetails,
          reviewedAt: null,
        };
      save(next);
    }
  }
  function updateObservation(
    id: string,
    patch: Partial<Observation>,
    invalidate = false,
  ) {
    const inspection = currentRef.current;
    if (!inspection) return;
    if (patch.area !== undefined) captureLabels.current.area = patch.area;
    if (patch.room !== undefined) captureLabels.current.room = patch.room;
    const isDraft = draftRef.current?.id === id;
    const existing = isDraft
      ? draftRef.current
      : inspection.observations.find((o) => o.id === id);
    if (!existing) return;
    const next = amendCapture(existing, patch, invalidate);
    if (!hasCaptureContent(next)) {
      draftRef.current = next;
      setDraft(next);
      if (!isDraft)
        save({
          ...inspection,
          status:
            inspection.status === "approved" ? "review" : inspection.status,
          observations: inspection.observations.filter((o) => o.id !== id),
        });
      return;
    }
    draftRef.current = null;
    setDraft(null);
    save({
      ...inspection,
      status: isDraft
        ? "capturing"
        : inspection.status === "approved"
          ? "review"
          : inspection.status,
      observations: isDraft
        ? [...inspection.observations, next]
        : inspection.observations.map((o) => (o.id === id ? next : o)),
    });
  }

  function open(inspection: Inspection) {
    currentRef.current = inspection;
    setCurrent(inspection);
    setSelected(inspection.observations[0]?.id || null);
    captureLabels.current = carryCaptureLabels(
      inspection.observations[inspection.observations.length - 1],
    );
    setPage("capture");
    setEditing(false);
    draftRef.current = null;
    setDraft(null);
    setMessage("");
  }
  function create(synthetic = false) {
    const inspection = synthetic
      ? syntheticInspection(randomUUID)
      : newInspection(randomUUID(), org);
    inspection.organisationId = org;
    open(inspection);
    save(inspection);
  }
  function addObservation() {
    if (voiceLock.current || busy) return;
    const i = currentRef.current;
    if (!i) return;
    const o = newObservation(randomUUID(), captureLabels.current);
    draftRef.current = o;
    setDraft(o);
    setSelected(o.id);
    setEditing(true);
    setCaptureFeedback("");
    Keyboard.dismiss();
  }
  async function leaveObservation(next: boolean) {
    if (voiceLock.current || busy) return;
    setBusy(true);
    try {
      await flushWrites();
      const i = currentRef.current;
      const active =
        draftRef.current || i?.observations.find((o) => o.id === selected);
      if (
        i &&
        active &&
        !hasCaptureContent(active) &&
        i.observations.some((o) => o.id === active.id)
      ) {
        save({
          ...i,
          observations: i.observations.filter((o) => o.id !== active.id),
        });
        await flushWrites();
      }
      const labels = carryCaptureLabels(active);
      captureLabels.current = labels;
      draftRef.current = null;
      setDraft(null);
      Keyboard.dismiss();
      if (next) {
        const o = newObservation(randomUUID(), labels);
        draftRef.current = o;
        setDraft(o);
        setSelected(o.id);
      } else {
        setEditing(false);
        setSelected(null);
      }
      setCaptureFeedback("");
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
    }
  }
  async function removeEvidence(ev: Evidence) {
    if (voiceLock.current || busy || !observation) return;
    setBusy(true);
    try {
      updateObservation(
        observation.id,
        { evidence: observation.evidence.filter((e) => e.id !== ev.id) },
        true,
      );
      await flushWrites();
      setPreview(null);
      setCaptureFeedback("Attachment removed. Original evidence retained.");
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (voiceActive || busy) return true;
        if (page === "capture" && editing) {
          void leaveObservation(false);
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [voiceActive, busy, page, editing, selected]);
  useEffect(() => {
    if (Platform.OS !== "web" || !voiceActive) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [voiceActive]);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    if (page !== "capture") return;
    let alive = true;
    let watch: Location.LocationSubscription | undefined;
    const remember = (
      r: Location.LocationObject,
      provenance: "recent-device-reading" | "device-reading",
    ) => {
      if (alive) locationCache.current = deviceReading(r, provenance);
    };
    void (async () => {
      try {
        const p = await Location.requestForegroundPermissionsAsync();
        if (!p.granted || !alive) return;
        const last = await Location.getLastKnownPositionAsync({
          maxAge: 120000,
        });
        if (last) remember(last, "recent-device-reading");
        if (!alive) return;
        watch = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          (r) => remember(r, "device-reading"),
        );
        if (!alive) watch.remove();
      } catch {}
    })();
    return () => {
      alive = false;
      watch?.remove();
      locationCache.current = null;
    };
  }, [page, org]);
  async function retryCapturedPhotos() {
    if (!store) return;
    setBusy(true);
    try {
      const failures = await recoverPhotos(store, photoIO);
      const rows = await store.list();
      setRecords(rows);
      const row = rows.find((r) => r.document.id === currentRef.current?.id);
      if (row) {
        currentRef.current = row.document;
        setCurrent(row.document);
        draftRef.current = null;
        setDraft(null);
      }
      setMessage(
        failures.length
          ? failures.length +
              " capture(s) still need their original source. Keep app data and retry."
          : "Captured photographs recovered.",
      );
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
    }
  }
  async function prepareCurrent() {
    if (!store || !currentRef.current) return;
    setBusy(true);
    try {
      await flushWrites();
      const result = await prepareInspection(
        store,
        currentRef.current.id,
        resizePhoto,
        setProgress,
      );
      currentRef.current = result.document;
      setCurrent(result.document);
      setRecords(await store.list());
      setMessage(
        result.failures.length
          ? result.failures.length +
              " derivatives failed. Originals remain saved; retry preparation."
          : "Image preparation complete. No transcription or AI was requested.",
      );
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }
  async function capturePhoto(
    photo: { uri: string; width: number; height: number },
    timestamp: string,
    captureId: string,
  ) {
    if (!store || !currentRef.current || !observation)
      throw new Error("Choose an observation first.");
    if (observation.evidence.length >= 20)
      throw new Error("Save & Next to add more evidence.");
    setCaptureFeedback("Saving original photo on this device…");
    await flushWrites();
    const location = recentLocation(locationCache.current);
    const evidence: Evidence = {
      id: captureId,
      kind: "photo",
      originalUri: retainedUri(captureId, "jpg"),
      aiUri: null,
      width: photo.width,
      height: photo.height,
      capturedAt: timestamp,
      location,
      durationSeconds: 0,
      mimeType: "image/jpeg",
      originalPath: null,
      aiPath: null,
      sha256: "",
      synthetic: false,
      preparation: "pending",
      preparationError: null,
    };
    const document = await persistPhoto(
      {
        id: captureId,
        inspectionId: currentRef.current.id,
        observation: { ...observation },
        evidence,
        sourceUri: photo.uri,
      },
      store,
      photoIO,
    );
    draftRef.current = null;
    setDraft(null);
    currentRef.current = document;
    setCurrent(document);
    setRecords(await store.list());
    setSaveState("All changes saved on this device");
    setCaptureFeedback("Photo attached · original saved · preparation pending");
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
  }
  async function startRecording() {
    if (!observation || !current || voiceLock.current) return;
    if (observation.evidence.length >= 20) {
      setMessage(
        "This observation supports up to 20 attachments. Save & Next to continue.",
      );
      return;
    }
    voiceLock.current = true;
    setVoiceActive(true);
    setVoicePreparing(true);
    setCaptureFeedback("Preparing microphone…");
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted)
        throw new Error("Microphone access was not granted.");
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recordingTarget.current = {
        inspectionId: current.id,
        observationId: observation.id,
        timestamp: new Date().toISOString(),
      };
      recorder.record();
      setVoicePreparing(false);
      setCaptureFeedback("Recording voice note");
    } catch (e) {
      voiceLock.current = false;
      setVoiceActive(false);
      setVoicePreparing(false);
      errorMessage(e);
    }
  }
  async function stopRecording() {
    const target = recordingTarget.current;
    if (!target || voiceSaving.current) return;
    voiceSaving.current = true;
    setBusy(true);
    try {
      setCaptureFeedback("Saving voice note on this device…");
      if (!voiceSource.current) {
        const seconds = recorder.currentTime;
        await recorder.stop();
        if (!recorder.uri) throw new Error("Recording did not return a file.");
        voiceSource.current = { uri: recorder.uri, seconds };
      }
      if (!stoppedVoice.current) {
        const id = randomUUID();
        const webm = Platform.OS === "web";
        const uri = await retainFile(
          voiceSource.current.uri,
          id,
          webm ? "webm" : "m4a",
        );
        stoppedVoice.current = {
          id,
          kind: "audio",
          originalUri: uri,
          aiUri: null,
          capturedAt: target.timestamp,
          location: null,
          durationSeconds: voiceSource.current.seconds,
          mimeType: webm ? "audio/webm" : "audio/mp4",
          originalPath: null,
          aiPath: null,
          sha256: await sha256(await readBytes(uri)),
          width: 0,
          height: 0,
          synthetic: false,
        };
      }
      const o =
        draftRef.current ||
        currentRef.current?.observations.find(
          (x) => x.id === target.observationId,
        );
      if (!o || currentRef.current?.id !== target.inspectionId)
        throw new Error("Recording target changed.");
      const ev = stoppedVoice.current;
      if (!o.evidence.some((e) => e.id === ev.id))
        updateObservation(o.id, { evidence: [...o.evidence, ev] }, true);
      else save(currentRef.current!);
      await flushWrites();
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      }).catch(() => {});
      recordingTarget.current = null;
      stoppedVoice.current = null;
      voiceSource.current = null;
      voiceLock.current = false;
      setVoiceActive(false);
      setCaptureFeedback("Voice note attached");
      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success,
      ).catch(() => {});
    } catch (e) {
      setCaptureFeedback(
        "Voice note not saved. Keep this screen open and retry Stop recording.",
      );
      errorMessage(e);
    } finally {
      voiceSaving.current = false;
      setBusy(false);
    }
  }
  async function reviewLocalImports(recover = false, scope = importScope) {
    setBusy(true);
    try {
      const source = await openLocalStore(scope);
      if (recover) {
        const failures = await recoverPhotos(source, photoIO);
        if (failures.length)
          throw new Error(
            "Some original captures still need recovery. No imports were made.",
          );
      }
      setImportCandidates(await source.list());
      setImportSelection([]);
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
    }
  }
  async function copyLocalImports() {
    if (!store || !supabase || !editor || importLock.current) return;
    importLock.current = true;
    setBusy(true);
    try {
      await flushWrites();
      const { data: member, error } = await supabase
        .from("organisation_members")
        .select("role")
        .eq("organisation_id", org)
        .eq("user_id", userId)
        .single();
      if (error || !member || !["admin", "inspector"].includes(member.role))
        throw new Error(
          "Current organisation permission could not be verified. Originals remain on this device.",
        );
      const source = await openLocalStore(importScope);
      let copied = 0,
        skipped = 0;
      for (const id of importSelection) {
        const result = await importLocalInspection(source, store, id, org, {
          read: readBytes,
          hash: sha256,
          remote: async (id) =>
            (await supabaseTransport(supabase!, readBytes, sha256).lookup!(id))
              ?.document || null,
        });
        if (result.imported) copied++;
        else skipped++;
      }
      setRecords(await store.list());
      setImportCandidates(null);
      setImportSelection([]);
      setMessage(
        `${copied} inspection(s) copied; ${skipped} already imported. Local originals remain intact. Select Synchronise queue to upload/pull; no AI was requested.`,
      );
    } catch (e) {
      errorMessage(e);
      setRecords(await store.list());
    } finally {
      importLock.current = false;
      setBusy(false);
    }
  }
  async function sync(id?: string) {
    if (!store || !supabase) {
      setMessage(
        "Mock mode saves locally. Configure Supabase to enable secure synchronisation.",
      );
      return;
    }
    setBusy(true);
    try {
      await flushWrites();
      const transport = supabaseTransport(supabase, readBytes, sha256);
      const pending = (await store.list()).filter(
        (r) => r.dirty && (!id || r.document.id === id),
      );
      for (const r of pending)
        await syncInspection(store, r.document.id, transport);
      const { data, error } = await supabase
        .from("inspections")
        .select("document,revision")
        .eq("organisation_id", org)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      await pullInspections(store, org, data || [], {
        hash: sha256,
        write: writeBytes,
        download: async (path) => {
          const { data: file, error } = await supabase!.storage
            .from("inspection-evidence")
            .download(path);
          if (error || !file)
            throw new Error(
              "Historical evidence could not be downloaded. Retry synchronisation.",
            );
          return blobBytes(file);
        },
      });
      const next = await store.list();
      setRecords(next);
      const updated = next.find(
        (r) => r.document.id === currentRef.current?.id,
      );
      if (updated) {
        setCurrent(updated.document);
        currentRef.current = updated.document;
      }
      setMessage("Synchronisation complete. No AI processing was requested.");
    } catch (e) {
      errorMessage(e);
      setRecords(await store.list());
    } finally {
      setBusy(false);
    }
  }
  async function processInspection(targetId?: string, regenerate = false) {
    if (!currentRef.current || !store || processingLock.current) return;
    let snapshot = currentRef.current;
    if (snapshot.status === "capturing") {
      setMessage("Finish the inspection before processing.");
      return;
    }
    if (regenerate && targetId && !acceptedQuote.current) {
      snapshot = {
        ...snapshot,
        observations: snapshot.observations.map((o) =>
          o.id === targetId ? { ...o, generation: o.generation + 1 } : o,
        ),
      };
      save(snapshot);
    }
    processingLock.current = true;
    let stage: ProcessingStage = "local_save";
    setBusy(true);
    setMessage("");
    try {
      await flushWrites();
      snapshot = currentRef.current!;
      if (
        acceptedQuote.current &&
        acceptedQuote.current.updatedAt !== snapshot.updatedAt
      ) {
        acceptedQuote.current = null;
        throw new Error("Inspection changed; request a fresh cost estimate.");
      }
      if (!liveMode) {
        const observations = snapshot.observations.map((o) =>
          !targetId || o.id === targetId
            ? {
                ...o,
                suggestion: mockSuggestion(o),
                transcript: o.evidence.some((e) => e.kind === "audio")
                  ? "[Mock mode: no speech recognition performed]"
                  : "",
                review: "pending" as const,
                reviewedAt: null,
                verifiedText: "",
              }
            : o,
        );
        save({
          ...snapshot,
          observations,
          status: "review",
          reportSummary: snapshot.reportSummary || draftSummary(snapshot),
        });
        setMessage(
          "Mock draft ready · $0 API spend. Photos and speech were not analysed.",
        );
      } else {
        if (!acceptedQuote.current) {
          stage = "photo_preparation";
          setProgress("Preparing saved originals; no paid request sent");
          const prepared = await prepareInspection(
            store,
            snapshot.id,
            resizePhoto,
            setProgress,
          );
          snapshot = prepared.document;
          currentRef.current = snapshot;
          setCurrent(snapshot);
          if (prepared.failures.length)
            throw prepared.errors[0] || new Error("Photo preparation failed.");
        }
        stage = "synchronisation";
        setProgress("Synchronising original evidence");
        await syncInspection(
          store,
          snapshot.id,
          supabaseTransport(supabase!, readBytes, sha256),
        );
        if (!acceptedQuote.current) {
          stage = "estimate";
          setProgress("Estimating provider usage; no paid request sent");
          const quote = await apiRequest("/estimate", org, {
            method: "POST",
            body: JSON.stringify({
              organisationId: org,
              inspectionId: snapshot.id,
              ...(targetId ? { observationId: targetId } : {}),
            }),
          });
          if (quote.provider !== "mock") {
            setCostReview({ quote, targetId, updatedAt: snapshot.updatedAt });
            return;
          }
        }
        setProgress(
          "Processing requested evidence. Keep this screen open; requests use the durable job cache.",
        );
        stage = "paid_request";
        const result = await apiRequest("/process", org, {
          method: "POST",
          body: JSON.stringify({
            organisationId: org,
            inspectionId: snapshot.id,
            ...(acceptedQuote.current
              ? { quoteFingerprint: acceptedQuote.current.fingerprint }
              : {}),
            ...(targetId ? { observationId: targetId } : {}),
          }),
        });
        stage = "apply_results";
        if (currentRef.current?.updatedAt !== snapshot.updatedAt)
          throw new Error(
            "Inspection changed during processing. Cached results are available on the next processing request.",
          );
        save({
          ...snapshot,
          status: "review",
          reportSummary: snapshot.reportSummary || draftSummary(snapshot),
          observations: snapshot.observations.map((o) => {
            const r = result.results.find((r: any) => r.observationId === o.id);
            return r
              ? {
                  ...o,
                  suggestion: r.suggestion,
                  transcript: r.transcript,
                  review: "pending",
                  verifiedText: "",
                  reviewedAt: null,
                }
              : o;
          }),
        });
        setMessage(
          result.failure
            ? `Partial draft saved. ${result.failure.message}`
            : "AI suggestions ready for inspector review. Usage recorded by the backend.",
        );
      }
      stage = "persist_report";
      await flushWrites();
      setPage("report");
    } catch (e) {
      const failure = processingFailure(stage, e);
      console.warn("[Impulse Inspect processing]", failure.diagnostic);
      setMessage(failure.message);
    } finally {
      processingLock.current = false;
      acceptedQuote.current = null;
      setBusy(false);
      setProgress("");
    }
  }
  async function signIn() {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setPassword("");
    } catch (e) {
      errorMessage(e);
    } finally {
      setBusy(false);
    }
  }
  const nav = [
    { id: "inspections", label: "Inspections", icon: "▦" },
    ...(current
      ? [
          { id: "capture", label: "Field capture", icon: "⊕" },
          { id: "report", label: "Report review", icon: "≡" },
        ]
      : []),
    ...(admin
      ? [
          { id: "admin", label: "AI expenditure", icon: "◴" },
          { id: "branding", label: "Report branding", icon: "B" },
        ]
      : []),
  ];
  if (liveMode && !userId)
    return (
      <SafeAreaView style={appStyles.login}>
        <View style={[styles.card, { width: "100%", maxWidth: 460 }]}>
          <Text style={appStyles.brand}>IMPULSE / INSPECT</Text>
          <Text style={styles.h1}>Your field workspace.</Text>
          <Text style={styles.body}>
            Sign in with your organisation account.
          </Text>
          <Field
            label="Email"
            value={email}
            autoCapitalize="none"
            keyboardType="email-address"
            onChangeText={setEmail}
          />
          <Field
            label="Password"
            value={password}
            secureTextEntry
            onChangeText={setPassword}
          />
          <Button
            title="Sign in"
            onPress={() => void signIn()}
            disabled={busy}
          />
          {Platform.OS === "web" && (
            <Button
              title="Forgot password?"
              secondary
              disabled={busy}
              onPress={() => {
                if (!email.trim()) {
                  setMessage("Enter your email address first.");
                  return;
                }
                setBusy(true);
                void supabase!.auth
                  .resetPasswordForEmail(email.trim(), {
                    redirectTo: window.location.origin + "/",
                  })
                  .then(({ error }) =>
                    setMessage(
                      error
                        ? "Recovery email could not be sent. Wait a moment and try again."
                        : "If this account exists, a recovery email has been sent. Open the newest link once on this PC while the app is running.",
                    ),
                  )
                  .catch(() =>
                    setMessage("Connection failed. Please try again."),
                  )
                  .finally(() => setBusy(false));
              }}
            />
          )}
          <Text accessibilityRole="alert" style={styles.body}>
            {message}
          </Text>
        </View>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={appStyles.root}>
      <StatusBar style="dark" />
      {wide && (
        <View style={appStyles.sidebar}>
          <Text style={appStyles.brand}>
            IMPULSE<Text style={{ color: "#84B6A6" }}> /</Text>
          </Text>
          <Text style={appStyles.wordmark}>inspect</Text>
          <Text style={appStyles.sideLabel}>FIELD WORKSPACE</Text>
          {nav.map((n) => (
            <Pressable
              key={n.id}
              disabled={busy || voiceActive || recording.isRecording}
              accessibilityRole="tab"
              accessibilityLabel={n.label}
              accessibilityState={{ selected: page === n.id }}
              onPress={() => setPage(n.id as typeof page)}
              style={[
                appStyles.nav,
                page === n.id && { backgroundColor: "#E5EEE5" },
              ]}
            >
              <Text style={{ fontSize: 21, color: colors.green }}>
                {n.icon}
              </Text>
              <Text
                style={{
                  fontWeight: page === n.id ? "700" : "500",
                  color: colors.ink,
                }}
              >
                {n.label}
              </Text>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <View style={appStyles.sideNote}>
            <Text style={styles.label}>Built for the field.</Text>
            <Text style={styles.body}>
              Capture now. Review with confidence.
            </Text>
            <Badge>{liveMode ? "SECURE WORKSPACE" : "LOCAL MOCK MODE"}</Badge>
          </View>
          <Text style={[styles.body, { fontSize: 11 }]}>
            IMPULSE ENGINEERING · V0.1
          </Text>
        </View>
      )}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            appStyles.topbar,
            keyboardVisible && !wide && { display: "none" },
          ]}
        >
          <View>
            <Text style={styles.label}>
              {wide ? "WORKSPACE  /  " : "IMPULSE INSPECT  /  "}
              {page === "admin" ? "ADMINISTRATION" : "INSPECTIONS"}
            </Text>
            <Text style={[styles.body, { fontSize: 12 }]}>{saveState}</Text>
          </View>
          <Badge amber={!liveMode}>
            {liveMode ? "SUPABASE" : "MOCK · NO API SPEND"}
          </Badge>
        </View>
        {!wide && !keyboardVisible && !(page === "capture" && editing) && (
          <ScrollView
            horizontal
            style={{
              flexGrow: 0,
              flexShrink: 0,
              height: 72,
              backgroundColor: "#FFF",
            }}
            contentContainerStyle={{ padding: 12, gap: 8 }}
          >
            {nav.map((n) => (
              <Button
                key={n.id}
                title={n.label}
                secondary={page !== n.id}
                disabled={busy || voiceActive || recording.isRecording}
                onPress={() => setPage(n.id as typeof page)}
              />
            ))}
          </ScrollView>
        )}
        <ScrollView
          contentContainerStyle={{
            padding: wide ? 36 : 18,
            gap: 24,
            maxWidth: 1240,
            width: "100%",
            alignSelf: "center",
            paddingBottom: 70,
          }}
          ref={captureScroll}
          keyboardShouldPersistTaps="handled"
        >
          {!!progress && (
            <View accessibilityLiveRegion="polite" style={appStyles.notice}>
              <Text style={styles.body}>{progress}</Text>
            </View>
          )}
          {!!message && (
            <View accessibilityRole="alert" style={appStyles.notice}>
              <Text style={[styles.body, { color: colors.ink }]}>
                {message}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss message"
                onPress={() => setMessage("")}
              >
                <Text style={styles.label}>Dismiss</Text>
              </Pressable>
            </View>
          )}
          {current?.localImport && (
            <View style={appStyles.notice}>
              <Text style={styles.body}>
                Imported from this device's local mock workspace. Imported AI
                suggestions are simulated drafts, not verified observations. The
                original local inspection is retained.
              </Text>
            </View>
          )}
          {liveMode && (
            <View style={styles.row}>
              {memberships.map((m) => (
                <Button
                  key={m.organisation_id}
                  title={`Organisation ${m.organisation_id.slice(0, 8)}`}
                  secondary={org !== m.organisation_id}
                  disabled={busy || voiceActive || recording.isRecording}
                  onPress={() => setOrg(m.organisation_id)}
                />
              ))}
              <Button
                title="Sign out"
                secondary
                disabled={busy || voiceActive || recording.isRecording}
                onPress={() => void supabase?.auth.signOut()}
              />
              {!memberships.length && (
                <Text style={styles.body}>
                  Your administrator must provision organisation membership
                  before syncing.
                </Text>
              )}
            </View>
          )}
          {page === "inspections" && (
            <>
              {liveMode && editor && (
                <View style={styles.card}>
                  <Text style={styles.h2}>
                    Bring local inspections into your organisation
                  </Text>
                  <Text style={styles.body}>
                    Review this device's local mock workspace. Copy only
                    selected inspections to organisation {org}. Original photos,
                    voice notes and local records stay on this device. Copies
                    upload only when you select Synchronise queue.
                  </Text>
                  <Button
                    title="Inspect local history on this device"
                    secondary
                    disabled={busy}
                    onPress={() => {
                      setBusy(true);
                      void inspectLocalHistory()
                        .then(setLocalDiagnostics)
                        .catch(errorMessage)
                        .finally(() => setBusy(false));
                    }}
                  />
                  {localDiagnostics && (
                    <View style={{ gap: 10 }}>
                      <Text style={styles.body}>{localDiagnostics.note}</Text>
                      <Text style={styles.body}>
                        {localDiagnostics.evidenceFiles} original/derived
                        evidence file(s) in this sandbox;{" "}
                        {localDiagnostics.otherDatabaseCount} other scoped
                        database(s), whose contents were not opened.
                      </Text>
                      {localDiagnostics.mockDatabases.map((db) => (
                        <View key={db.name} style={{ gap: 8 }}>
                          <Text style={styles.body}>
                            {db.name}:{" "}
                            {db.records === null
                              ? "unreadable record count"
                              : `${db.records} local record(s)`}
                          </Text>
                          {!!db.records && (
                            <Button
                              secondary
                              disabled={busy}
                              title={`Review existing workspace · ${db.records} records`}
                              onPress={() => {
                                setImportScope(db.scope);
                                void reviewLocalImports(false, db.scope);
                              }}
                            />
                          )}
                        </View>
                      ))}
                      {!localDiagnostics.mockDatabases.some(
                        (db) => !!db.records,
                      ) && (
                        <Text style={styles.body}>
                          No populated mock database was found in this Expo
                          experience. Keep Expo Go installed and check the
                          previous entry under recent projects. Opening a
                          different Expo URL can use a different sandbox. Do not
                          reset storage or create replacement inspections.
                        </Text>
                      )}
                    </View>
                  )}
                  {importCandidates === null ? (
                    <Button
                      title="Review local mock inspections"
                      secondary
                      disabled={!store || busy}
                      onPress={() => void reviewLocalImports()}
                    />
                  ) : (
                    <>
                      <Text style={styles.body}>
                        {importCandidates.length} local inspection(s).
                        Previously imported snapshots are skipped; later source
                        edits are not merged automatically.
                      </Text>
                      {importCandidates.map((r) => (
                        <Button
                          key={r.document.id}
                          secondary
                          disabled={busy}
                          title={`${importSelection.includes(r.document.id) ? "Selected" : "Select"}: ${r.document.site || r.document.customer || "Untitled inspection"} · ${r.document.observations.length} observations · ${r.document.synthetic ? "synthetic" : "local capture"}`}
                          onPress={() =>
                            setImportSelection((s) =>
                              s.includes(r.document.id)
                                ? s.filter((id) => id !== r.document.id)
                                : [...s, r.document.id],
                            )
                          }
                        />
                      ))}
                      <Button
                        title={`Copy ${importSelection.length} selected inspection(s)`}
                        disabled={busy || !importSelection.length}
                        onPress={() => void copyLocalImports()}
                      />
                      <Button
                        title="Recover interrupted local captures"
                        secondary
                        disabled={busy}
                        onPress={() => void reviewLocalImports(true)}
                      />
                      <Button
                        title="Cancel import"
                        secondary
                        disabled={busy}
                        onPress={() => {
                          setImportCandidates(null);
                          setImportSelection([]);
                        }}
                      />
                    </>
                  )}
                </View>
              )}
              <View style={[styles.row, { justifyContent: "space-between" }]}>
                <View style={{ gap: 7 }}>
                  <Text style={styles.h1}>Every detail. Captured.</Text>
                  <Text style={styles.body}>
                    Your inspections, evidence and reports in one place.
                  </Text>
                </View>
                <Button
                  title="＋ New inspection"
                  disabled={!store || busy || !editor}
                  onPress={() => create()}
                />
              </View>
              <View style={styles.row}>
                {[
                  ["Inspections", records.length],
                  [
                    "In the field",
                    records.filter((r) => r.document.status === "capturing")
                      .length,
                  ],
                  [
                    "Awaiting review",
                    records.filter((r) => r.document.status === "review")
                      .length,
                  ],
                  [
                    "On upload queue",
                    liveMode ? records.filter((r) => r.dirty).length : 0,
                  ],
                ].map(([label, value], index) => (
                  <View
                    key={label}
                    style={[
                      styles.card,
                      { flex: 1, minWidth: 140, padding: 20 },
                    ]}
                  >
                    <Text style={styles.label}>{label}</Text>
                    <Text
                      style={[
                        styles.h1,
                        index === 1 && { color: colors.orange },
                      ]}
                    >
                      {value}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={appStyles.hero}>
                <View style={{ flex: 1, gap: 12, minWidth: 220 }}>
                  <Badge>OFFLINE FIRST. EVIDENCE ALWAYS.</Badge>
                  <Text style={[styles.h2, { fontSize: 27 }]}>
                    Less paperwork.{"\n"}More perspective.
                  </Text>
                  <Text style={styles.body}>
                    Keep original photographs, voice notes and location
                    together. You decide when AI processing begins.
                  </Text>
                  <View style={styles.row}>
                    <Button
                      title="Try a synthetic inspection ↗"
                      onPress={() => create(true)}
                      disabled={!store || !editor}
                      secondary
                    />
                    <Button
                      title="Synchronise queue"
                      onPress={() => void sync()}
                      disabled={busy || !store || !editor}
                      secondary
                    />
                  </View>
                </View>
                <View style={appStyles.heroGraphic}>
                  <View style={appStyles.graphicInner}>
                    <Text style={{ fontSize: 70, color: "#A6CBB9" }}>⌖</Text>
                    <Text style={styles.label}>CAPTURE → REVIEW → REPORT</Text>
                  </View>
                </View>
              </View>
              <View style={styles.card}>
                <View style={[styles.row, { justifyContent: "space-between" }]}>
                  <Text style={styles.h2}>Inspection register</Text>
                  <View style={{ width: wide ? 300 : "100%" }}>
                    <Field
                      label="Search inspections"
                      value={search}
                      placeholder="Customer, site or inspection type"
                      onChangeText={setSearch}
                    />
                  </View>
                </View>
                {!records.length && (
                  <View style={{ paddingVertical: 40, gap: 10 }}>
                    <Text style={styles.h2}>
                      Your next inspection starts here.
                    </Text>
                    <Text style={styles.body}>
                      Start a new inspection or explore the workflow with
                      clearly labelled synthetic evidence.
                    </Text>
                  </View>
                )}
                {records
                  .filter((r) =>
                    `${r.document.site} ${r.document.customer} ${r.document.template}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((r) => (
                    <Pressable
                      key={r.document.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${r.document.site || "Untitled inspection"}`}
                      onPress={() => open(r.document)}
                      style={appStyles.registerRow}
                    >
                      <View style={appStyles.registerIcon}>
                        <Text style={{ fontSize: 24, color: colors.green }}>
                          ▤
                        </Text>
                      </View>
                      <View style={{ flex: 1, gap: 5 }}>
                        <Text style={[styles.h2, { fontSize: 16 }]}>
                          {r.document.site || "Untitled inspection"}
                        </Text>
                        <Text style={[styles.body, { fontSize: 12 }]}>
                          {r.document.customer || "Customer not entered"} ·{" "}
                          {r.document.observations.length} observations ·{" "}
                          {new Date(r.document.createdAt).toLocaleDateString()}
                        </Text>
                        {r.error && (
                          <Text style={{ color: "#A34420" }}>{r.error}</Text>
                        )}
                      </View>
                      <View style={{ gap: 6 }}>
                        <Badge amber={r.document.status !== "approved"}>
                          {r.document.status.toUpperCase()}
                        </Badge>
                        {r.document.synthetic && <Badge>SYNTHETIC</Badge>}
                        {r.document.localImport && <Badge>LOCAL IMPORT</Badge>}
                        {liveMode && (
                          <Text style={{ color: colors.muted, fontSize: 10 }}>
                            {r.dirty
                              ? `Queued · ${r.attempts} retries`
                              : "Synchronised"}
                          </Text>
                        )}
                      </View>
                      <Text style={styles.h2}>↗</Text>
                    </Pressable>
                  ))}
              </View>
            </>
          )}
          {page === "capture" && current && (
            <>
              <View style={[styles.row, { justifyContent: "space-between" }]}>
                <View>
                  <Text style={styles.h1}>
                    {current.site || "New inspection"}
                  </Text>
                  <Text style={styles.body}>
                    Capture the evidence. Keep the context.
                  </Text>
                </View>
                <Badge>{current.status.toUpperCase()}</Badge>
              </View>
              {!editing && (
                <View style={styles.card}>
                  <View style={styles.row}>
                    <Field
                      label="Customer"
                      value={current.customer}
                      editable={editor && !busy}
                      onChangeText={(customer) =>
                        updateInspection({ customer })
                      }
                    />
                    <Field
                      label="Site / address"
                      value={current.site}
                      editable={editor && !busy}
                      onChangeText={(site) => updateInspection({ site })}
                    />
                  </View>
                  <Text style={styles.label}>INSPECTION TEMPLATE</Text>
                  <View style={styles.row}>
                    {availableTemplates.map((t) => (
                      <Button
                        key={t.id}
                        title={t.name}
                        secondary={current.template !== t.id}
                        disabled={!editor || busy}
                        onPress={() =>
                          updateInspection({
                            template: t.id,
                            templateConfiguration: {
                              name: t.name,
                              brand:
                                t.configuration?.brand || "IMPULSE ENGINEERING",
                              reportTitle:
                                t.configuration?.reportTitle ||
                                "Inspection report",
                            },
                          })
                        }
                      />
                    ))}
                  </View>
                  <Field
                    label="Description · keyboard dictation supported"
                    value={current.description}
                    multiline
                    editable={editor && !busy}
                    onChangeText={(description) =>
                      updateInspection({ description })
                    }
                  />
                </View>
              )}
              {!editing && (
                <View style={[styles.row, { justifyContent: "space-between" }]}>
                  <Text style={styles.h2}>
                    Observations{" "}
                    <Text style={{ color: colors.muted }}>
                      {" "}
                      / {current.observations.length}
                    </Text>
                  </Text>
                </View>
              )}
              {!editing && (
                <View style={styles.row}>
                  {current.observations.map((o, index) => (
                    <Button
                      key={o.id}
                      title={`${String(index + 1).padStart(2, "0")} · ${o.asset || o.area || "Observation"}`}
                      secondary={selected !== o.id}
                      disabled={voiceActive || recording.isRecording || busy}
                      onPress={() => {
                        setSelected(o.id);
                        captureLabels.current = carryCaptureLabels(o);
                        setEditing(true);
                        draftRef.current = null;
                        setDraft(null);
                      }}
                    />
                  ))}
                </View>
              )}
              {editing && observation ? (
                <View style={styles.card}>
                  <Text style={styles.h2}>Observation capture</Text>
                  <Text style={styles.body}>
                    Photographs and voice notes first. Labels and text are
                    optional.
                  </Text>
                  <Text accessibilityLiveRegion="polite" style={styles.label}>
                    {
                      observation.evidence.filter((e) => e.kind === "photo")
                        .length
                    }{" "}
                    photos ·{" "}
                    {
                      observation.evidence.filter((e) => e.kind === "audio")
                        .length
                    }{" "}
                    voice notes
                  </Text>
                  <Text style={[styles.body, { fontSize: 12 }]}>
                    Multiple photographs can support one observation. Original
                    files are retained separately from smaller AI copies. No
                    background AI calls.
                  </Text>
                  <View style={styles.row}>
                    {observation.evidence.map((ev) => (
                      <View
                        key={ev.id}
                        style={[
                          appStyles.evidence,
                          { width: wide ? 220 : "100%" },
                        ]}
                      >
                        {ev.kind === "photo" ? (
                          ev.synthetic ? (
                            <View style={appStyles.syntheticPhoto}>
                              <Text style={{ fontSize: 50, color: "#6D9688" }}>
                                ▧
                              </Text>
                              <Text style={styles.label}>
                                SYNTHETIC EVIDENCE
                              </Text>
                              <Text style={[styles.body, { fontSize: 11 }]}>
                                No real photograph
                              </Text>
                            </View>
                          ) : (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Preview photograph"
                              disabled={voiceActive || busy}
                              onPress={() => setPreview(ev)}
                            >
                              <Image
                                source={{
                                  uri: resolveFileUri(
                                    ev.aiUri || ev.originalUri,
                                  ),
                                }}
                                style={{ height: 155, borderRadius: 8 }}
                                accessibilityLabel="Captured inspection evidence"
                              />
                            </Pressable>
                          )
                        ) : (
                          <>
                            <Text style={styles.h2}>♫ Voice note</Text>
                            <Text style={styles.body}>
                              {ev.durationSeconds.toFixed(1)} seconds
                            </Text>
                            <AudioEvidence
                              uri={ev.originalUri}
                              disabled={voiceActive || busy}
                            />
                          </>
                        )}
                        <Text style={[styles.body, { fontSize: 10 }]}>
                          {new Date(ev.capturedAt).toLocaleString()}
                        </Text>
                        <Text style={[styles.body, { fontSize: 10 }]}>
                          {ev.location
                            ? `${ev.location.latitude.toFixed(5)}, ${ev.location.longitude.toFixed(5)} · device accuracy ±${ev.location.accuracy?.toFixed(0) ?? "?"} m`
                            : "Location unavailable"}
                        </Text>
                        <Text selectable style={[styles.body, { fontSize: 9 }]}>
                          {ev.location
                            ? "Device position · " +
                              (ev.location.timestamp ||
                                "reading time unavailable") +
                              " · " +
                              (ev.location.provenance ||
                                "legacy-device-reading") +
                              (ev.location.accuracy === null
                                ? " · accuracy unknown"
                                : ev.location.accuracy > 50
                                  ? " · low accuracy"
                                  : "") +
                              " · not a precise asset location\n"
                            : ""}
                          {ev.kind === "photo"
                            ? "Preparation: " +
                              (ev.preparation ||
                                (ev.aiUri ? "ready" : "pending"))
                            : ""}
                          {ev.preparationError
                            ? " · " + ev.preparationError
                            : ""}
                          {"\n"}Evidence {ev.id}
                        </Text>
                        <Button
                          title={
                            ev.kind === "photo"
                              ? "Remove photograph"
                              : "Remove voice note"
                          }
                          secondary
                          disabled={busy || voiceActive}
                          onPress={() => void removeEvidence(ev)}
                        />
                      </View>
                    ))}
                  </View>
                  <View style={styles.row}>
                    <Field
                      label="Area · persists until changed"
                      value={observation.area}
                      editable={editor && !busy}
                      onChangeText={(area) =>
                        updateObservation(observation.id, { area }, true)
                      }
                    />
                    <Field
                      label="Room"
                      value={observation.room}
                      editable={editor && !busy}
                      onChangeText={(room) =>
                        updateObservation(observation.id, { room }, true)
                      }
                    />
                    <Field
                      label="Asset"
                      value={observation.asset}
                      editable={editor && !busy}
                      onChangeText={(asset) =>
                        updateObservation(observation.id, { asset }, true)
                      }
                    />
                  </View>
                  <Field
                    label="Inspector observation · optional"
                    value={observation.text}
                    multiline
                    placeholder="Describe only what you observed…"
                    editable={editor && !busy}
                    onChangeText={(text) =>
                      updateObservation(observation.id, { text }, true)
                    }
                  />
                </View>
              ) : !editing && !current.observations.length ? (
                <View style={styles.card}>
                  <Text style={styles.body}>
                    Add your first observation, then attach photographs, text or
                    a voice note.
                  </Text>
                </View>
              ) : null}
              {!editing && (
                <View style={styles.row}>
                  <Button
                    title="Prepare images / retry"
                    secondary
                    disabled={
                      !editor ||
                      busy ||
                      voiceActive ||
                      current.status === "capturing"
                    }
                    onPress={() => void prepareCurrent()}
                  />
                  <Button
                    title="Retry captured photos"
                    secondary
                    disabled={!editor || busy || voiceActive}
                    onPress={() => void retryCapturedPhotos()}
                  />
                  <Button
                    title="Synchronise inspection"
                    disabled={
                      !editor || busy || voiceActive || recording.isRecording
                    }
                    onPress={() => void sync(current.id)}
                    secondary
                  />
                  <Button
                    title={
                      liveMode
                        ? "Request AI processing"
                        : "Generate mock draft · $0"
                    }
                    onPress={() => void processInspection()}
                    disabled={
                      !editor ||
                      busy ||
                      recording.isRecording ||
                      current.status === "capturing"
                    }
                    secondary
                  />
                  <Button
                    title="Edit report manually"
                    onPress={() => setPage("report")}
                    disabled={busy || voiceActive || recording.isRecording}
                    secondary
                  />
                </View>
              )}
            </>
          )}
          {page === "report" && current && (
            <>
              <View style={[styles.row, { justifyContent: "space-between" }]}>
                <View>
                  <Text style={styles.h1}>Review with confidence.</Text>
                  <Text style={styles.body}>
                    {current.site || "Untitled inspection"} ·{" "}
                    {current.observations.length} observations
                  </Text>
                </View>
                <Button
                  title="Export branded PDF ↗"
                  disabled={busy || !store}
                  onPress={() => {
                    void (async () => {
                      setBusy(true);
                      try {
                        await flushWrites();
                        await exportReport(currentRef.current!);
                      } catch (e) {
                        errorMessage(e);
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                />
              </View>
              <ReportControls
                inspection={current}
                editable={editor}
                onChange={updateInspection}
                onError={setMessage}
                beforeExport={flushWrites}
              />
              <View style={appStyles.notice}>
                <Text style={styles.body}>
                  AI categories, image usability checks and transcripts are
                  suggestions. Only findings explicitly approved by an inspector
                  are marked verified. Report editing and PDF export make no AI
                  calls.
                </Text>
              </View>
              <View style={styles.card}>
                <View style={styles.row}>
                  <Field
                    label="Report brand"
                    value={current.templateConfiguration.brand}
                    editable={editor && !busy}
                    onChangeText={(brand) =>
                      updateInspection({
                        templateConfiguration: {
                          ...current.templateConfiguration,
                          brand,
                        },
                        status: "review",
                      })
                    }
                  />
                  <Field
                    label="Report title"
                    value={current.templateConfiguration.reportTitle}
                    editable={editor && !busy}
                    onChangeText={(reportTitle) =>
                      updateInspection({
                        templateConfiguration: {
                          ...current.templateConfiguration,
                          reportTitle,
                        },
                        status: "review",
                      })
                    }
                  />
                </View>
                <Field
                  label="Inspector report summary · editable"
                  multiline
                  value={current.reportSummary}
                  editable={editor && !busy}
                  onChangeText={(reportSummary) =>
                    updateInspection({ reportSummary, status: "review" })
                  }
                />
              </View>
              <View style={styles.card}>
                <Text style={styles.h2}>
                  Draft report structure · unverified grouping
                </Text>
                {draftGroups(current).map((g) => (
                  <Text key={g.section + "|" + g.label} style={styles.body}>
                    {g.section} / {g.label} · {g.observationIds.length}{" "}
                    observation(s)
                  </Text>
                ))}
              </View>
              {current.observations.map((o, index) => (
                <View key={o.id} style={styles.card}>
                  <View
                    style={[styles.row, { justifyContent: "space-between" }]}
                  >
                    <Text style={styles.h2}>
                      {String(index + 1).padStart(2, "0")} /{" "}
                      {[o.area, o.room, o.asset].filter(Boolean).join(" · ") ||
                        "Observation"}
                    </Text>
                    <Badge amber={o.review !== "approved"}>
                      {o.review === "approved"
                        ? "INSPECTOR VERIFIED"
                        : o.review === "rejected"
                          ? "SUGGESTION REJECTED"
                          : "REVIEW REQUIRED"}
                    </Badge>
                  </View>
                  <Text style={styles.label}>
                    ORIGINAL INSPECTOR OBSERVATION
                  </Text>
                  <Text style={styles.body}>
                    {o.text ||
                      "No text entered. Review evidence and enter a verified observation below."}
                  </Text>
                  {o.suggestion && (
                    <View style={appStyles.suggestion}>
                      <Badge amber>AI SUGGESTION · UNVERIFIED</Badge>
                      <Text style={styles.body}>
                        Suggested category: {o.suggestion.category}
                      </Text>
                      {!!o.suggestion.professionalDescription && (
                        <>
                          <Text style={styles.body}>
                            {o.suggestion.professionalDescription}
                          </Text>
                          <Text style={styles.body}>
                            Likely asset:{" "}
                            {o.suggestion.likelyAssetType || "Unknown"} ·
                            Section: {o.suggestion.reportSection} · Group:{" "}
                            {o.suggestion.groupLabel}
                          </Text>
                          <Text style={styles.body}>
                            Draft executive summary:{" "}
                            {o.suggestion.executiveSummary}
                          </Text>
                          <Text style={styles.body}>
                            Follow-ups:{" "}
                            {o.suggestion.followUpActions?.join("; ")}
                          </Text>
                          <Text style={styles.body}>
                            Limitations: {o.suggestion.limitations?.join("; ")}
                          </Text>
                          <Text style={styles.body}>
                            Supporting evidence:{" "}
                            {o.suggestion.supportingEvidenceIds?.join(", ")}
                          </Text>
                          <Button
                            title="Use AI draft for inspector editing"
                            secondary
                            disabled={!editor || busy}
                            onPress={() =>
                              updateObservation(o.id, {
                                verifiedText:
                                  o.suggestion!.professionalDescription || "",
                                review: "pending",
                                reviewedAt: null,
                              })
                            }
                          />
                        </>
                      )}
                      {o.suggestion.evidenceChecks.map((c) => (
                        <Text
                          key={c.evidenceId}
                          style={[styles.body, { fontSize: 12 }]}
                        >
                          Photo {c.evidenceId.slice(0, 8)} · visibility:{" "}
                          {c.visibility}
                        </Text>
                      ))}
                    </View>
                  )}
                  {!!o.transcript && (
                    <View style={appStyles.suggestion}>
                      <Text style={styles.label}>
                        AI TRANSCRIPT · UNVERIFIED
                      </Text>
                      <Text style={styles.body}>{o.transcript}</Text>
                    </View>
                  )}
                  <Field
                    label="Inspector-verified finding · manually editable"
                    value={o.verifiedText}
                    multiline
                    editable={editor && !busy}
                    placeholder="Review the original evidence, then write or edit the finding…"
                    onChangeText={(verifiedText) =>
                      updateObservation(o.id, {
                        verifiedText,
                        review: "pending",
                        reviewedAt: null,
                      })
                    }
                  />
                  {(
                    ["asset", "category", "actions", "limitations"] as const
                  ).map((key) => (
                    <Field
                      key={key}
                      label={"Reviewed finding " + key}
                      value={(o.reportContent || blankFinding)[key]}
                      multiline
                      editable={editor && !busy}
                      onChangeText={(value) =>
                        updateObservation(o.id, {
                          reportContent: {
                            ...(o.reportContent || blankFinding),
                            [key]: value,
                          },
                          review: "pending",
                          reviewedAt: null,
                        })
                      }
                    />
                  ))}
                  {o.evidence
                    .filter((e) => e.kind === "photo")
                    .map((e, n) => (
                      <View key={e.id}>
                        <Field
                          label={"Photograph " + (n + 1) + " caption"}
                          value={o.reportContent?.captions[e.id] || ""}
                          editable={editor && !busy}
                          onChangeText={(value) =>
                            updateObservation(o.id, {
                              reportContent: {
                                ...(o.reportContent || blankFinding),
                                captions: {
                                  ...(o.reportContent?.captions || {}),
                                  [e.id]: value,
                                },
                              },
                              review: "pending",
                              reviewedAt: null,
                            })
                          }
                        />
                        <Button
                          title={
                            o.reportContent?.largePhotos?.includes(e.id)
                              ? "Use standard size for photograph " + (n + 1)
                              : "Show photograph " + (n + 1) + " at full width"
                          }
                          secondary
                          disabled={!editor || busy}
                          onPress={() => {
                            const reportContent =
                              o.reportContent || blankFinding;
                            const selected = reportContent.largePhotos || [];
                            updateObservation(o.id, {
                              reportContent: {
                                ...reportContent,
                                largePhotos: selected.includes(e.id)
                                  ? selected.filter((id) => id !== e.id)
                                  : [...selected, e.id],
                              },
                            });
                          }}
                        />
                      </View>
                    ))}
                  <View style={styles.row}>
                    <Button
                      title="Approve finding"
                      disabled={!editor || busy || !o.verifiedText.trim()}
                      onPress={() => {
                        try {
                          updateObservation(
                            o.id,
                            reviewObservation(o, "approved", o.verifiedText),
                          );
                        } catch (e) {
                          errorMessage(e);
                        }
                      }}
                    />
                    <Button
                      title="Use inspector text"
                      disabled={!editor || busy || !o.text}
                      secondary
                      onPress={() =>
                        updateObservation(o.id, {
                          verifiedText: o.text,
                          review: "pending",
                        })
                      }
                    />
                    <Button
                      title="Reject AI suggestion"
                      disabled={!editor || busy}
                      secondary
                      onPress={() =>
                        updateObservation(
                          o.id,
                          reviewObservation(o, "rejected", ""),
                        )
                      }
                    />
                    <Button
                      title="Regenerate this suggestion"
                      secondary
                      disabled={
                        !editor || busy || current.status === "capturing"
                      }
                      onPress={() => void processInspection(o.id, true)}
                    />
                  </View>
                  <Text style={[styles.body, { fontSize: 11 }]}>
                    {o.evidence.length} evidence reference(s) retained ·
                    generation {o.generation + 1}
                    {o.reviewedAt
                      ? ` · reviewed ${new Date(o.reviewedAt).toLocaleString()}`
                      : ""}
                  </Text>
                </View>
              ))}
              <View style={styles.row}>
                <Button
                  title="Mark report reviewed"
                  disabled={
                    !editor ||
                    busy ||
                    !current.observations.length ||
                    current.observations.some((o) => o.review === "pending")
                  }
                  onPress={() => updateInspection({ status: "approved" })}
                />
                <Button
                  title={
                    liveMode ? "Request AI draft" : "Request mock draft · $0"
                  }
                  disabled={!editor || busy || current.status === "capturing"}
                  secondary
                  onPress={() => void processInspection()}
                />
              </View>
            </>
          )}
          {page === "branding" && admin && (
            <ReportBranding
              key={org}
              organisationId={org}
              onError={setMessage}
            />
          )}
          {page === "admin" && admin && (
            <>
              <Admin organisationId={org} onError={setMessage} />
            </>
          )}
        </ScrollView>
        {page === "capture" && current && (
          <CaptureDock
            editing={editing}
            count={current.observations.filter(hasCaptureContent).length}
            status={saveState}
            feedback={captureFeedback}
            recording={voiceActive}
            preparing={voicePreparing}
            elapsed={recording.durationMillis}
            disabled={!editor || busy}
            onAdd={addObservation}
            onPhoto={() => {
              Keyboard.dismiss();
              setCamera(true);
            }}
            onVoice={() =>
              void (voiceActive ? stopRecording() : startRecording())
            }
            onNext={() => void leaveObservation(true)}
            onReturn={() => void leaveObservation(false)}
            onFinish={() => {
              updateInspection({ status: "finished" });
              setMessage(
                "Inspection finished and saved locally. Processing remains a separate action.",
              );
            }}
          />
        )}
      </KeyboardAvoidingView>
      {costReview && (
        <Modal transparent onRequestClose={() => setCostReview(null)}>
          <SafeAreaView
            style={{
              flex: 1,
              backgroundColor: "#0008",
              justifyContent: "center",
              padding: 20,
            }}
          >
            <View style={styles.card}>
              <Text style={styles.h2}>Review processing expenditure</Text>
              <Text style={styles.body}>
                Provider: {costReview.quote.provider} · {costReview.quote.model}
                {"\n"}Conservative maximum estimate: USD{" "}
                {costReview.quote.estimatedUsd.toFixed(4)}
                {"\n"}
                {costReview.quote.newOperations} new operations ·{" "}
                {costReview.quote.cachedOperations} cached{"\n"}Organisation
                available: USD{" "}
                {costReview.quote.organisationRemainingUsd.toFixed(4)}
                {"\n"}Inspection available: USD{" "}
                {costReview.quote.inspectionRemainingUsd.toFixed(4)}
              </Text>
              <Text style={styles.body}>
                Estimates use configured prices. Reported tokens and measured
                audio duration are recorded after processing. All descriptions
                remain drafts.
              </Text>
              {(costReview.quote.blocked ||
                costReview.quote.allowanceExceeded) && (
                <Text style={styles.body}>
                  Processing blocked: a usage limit or unresolved provider job
                  requires attention.
                </Text>
              )}
              {costReview.quote.firstPaidTestApproved === false && (
                <Text style={styles.body}>
                  Live AI is configured. The first paid inspection test is
                  awaiting explicit owner approval.
                </Text>
              )}
              <Button
                title="Confirm paid processing"
                disabled={
                  costReview.quote.blocked ||
                  costReview.quote.allowanceExceeded ||
                  costReview.quote.paidProcessingEnabled === false ||
                  costReview.quote.firstPaidTestApproved === false
                }
                onPress={() => {
                  const c = costReview;
                  acceptedQuote.current = {
                    fingerprint: c.quote.fingerprint,
                    updatedAt: c.updatedAt,
                    targetId: c.targetId,
                  };
                  setCostReview(null);
                  void processInspection(c.targetId);
                }}
              />
              <Button
                title="Cancel processing"
                secondary
                onPress={() => setCostReview(null)}
              />
            </View>
          </SafeAreaView>
        </Modal>
      )}
      {preview && (
        <Modal onRequestClose={() => setPreview(null)}>
          <SafeAreaView
            style={{
              flex: 1,
              backgroundColor: colors.cream,
              padding: 18,
              gap: 12,
            }}
          >
            <Image
              source={{ uri: resolveFileUri(preview.originalUri) }}
              resizeMode="contain"
              style={{ flex: 1 }}
              accessibilityLabel="Original photograph preview"
            />
            <Button title="Close preview" onPress={() => setPreview(null)} />
            <Button
              title="Remove photograph"
              secondary
              disabled={busy}
              onPress={() => void removeEvidence(preview)}
            />
          </SafeAreaView>
        </Modal>
      )}
      {camera && (
        <CaptureCamera
          onCapture={async (photo, timestamp, captureId) => {
            try {
              await capturePhoto(photo, timestamp, captureId);
            } catch (e) {
              setCaptureFeedback("Photo not saved. Retry capture.");
              throw e;
            }
          }}
          onClose={() => setCamera(false)}
        />
      )}
    </SafeAreaView>
  );
}
export default function App() {
  const [recovering, setRecovering] = useState(liveMode && recoveryIntent);
  return (
    <SafeAreaProvider>
      {recovering ? (
        <PasswordRecovery onDone={() => setRecovering(false)} />
      ) : (
        <Workspace />
      )}
    </SafeAreaProvider>
  );
}
const appStyles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", backgroundColor: colors.cream },
  login: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.cream,
    padding: 24,
  },
  sidebar: {
    width: 235,
    backgroundColor: "#FDFEF9",
    borderRightWidth: 1,
    borderRightColor: colors.line,
    padding: 24,
    gap: 8,
  },
  brand: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "800",
    letterSpacing: 3,
    marginTop: 14,
  },
  wordmark: {
    color: colors.green,
    fontSize: 29,
    fontWeight: "400",
    letterSpacing: -1,
    marginBottom: 45,
  },
  sideLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 1.6,
    marginBottom: 12,
  },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 9,
  },
  sideNote: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    paddingVertical: 20,
    gap: 10,
  },
  topbar: {
    paddingHorizontal: 28,
    paddingVertical: 18,
    backgroundColor: "#FDFEF9",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  notice: {
    backgroundColor: "#EAF0E4",
    borderColor: "#D0DFCC",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  hero: {
    backgroundColor: "#E6EEE2",
    borderRadius: 18,
    padding: 28,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 24,
    borderWidth: 1,
    borderColor: "#D1DFCB",
  },
  heroGraphic: {
    flex: 0.65,
    minWidth: 180,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 200,
  },
  graphicInner: {
    backgroundColor: "#DAE6D6",
    borderWidth: 1,
    borderColor: "#BCD0BB",
    borderRadius: 100,
    width: 205,
    height: 205,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  registerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 15,
    paddingVertical: 19,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  registerIcon: {
    height: 50,
    width: 50,
    borderRadius: 12,
    backgroundColor: colors.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  evidence: {
    backgroundColor: "#F8FAF6",
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  syntheticPhoto: {
    backgroundColor: "#DFE9DC",
    borderRadius: 8,
    height: 155,
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  suggestion: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: "#FFF6E9",
    gap: 10,
  },
});
