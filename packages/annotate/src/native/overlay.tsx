import { type AppTheme, darkTheme } from "@repo/design/unistyles";
import { useMachine } from "@xstate/react";
import { Effect } from "effect";
import { usePathname } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  type GestureResponderEvent,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { fromPromise } from "xstate";
import { annotationsEndpoint, createAnnotationClient } from "../client";
import {
  isDraftSubmittable,
  overlayMachine,
  type SaveNoteInput,
  type SaveNoteOutput,
} from "../machine";
import { OVERLAY_MARKER } from "../overlay-marker";
import { actionLabels, relativeTime, statusLabels, truncateMiddle } from "../react/format";
import { useAnnotations } from "../react/use-annotations";
import {
  type Annotation,
  AnnotationLimits,
  type AnnotationStatus,
  type BoundingBox,
} from "../schema";
import { formatSource } from "../source";
import { availableActions, nextStatus } from "../status";
import { inspectAtPoint } from "./inspector";
import { captureNativeScreen } from "./screenshot";

export interface AnnotateNativeOverlayProps {
  /** Origin of the product's api dev server, e.g. `http://192.168.1.20:3000`. */
  readonly apiUrl: string;
  /** Sent as `x-annotate-token` when the API sets `ANNOTATE_DEV_TOKEN`. */
  readonly token?: string;
  readonly author?: string;
  /** Defaults to the shared `@repo/design` dark theme the apps register with Unistyles. */
  readonly theme?: AppTheme;
  /** Distance of the floating button from the bottom-right corner (clears tab bars). */
  readonly offset?: { readonly right: number; readonly bottom: number };
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

function makeStyles(theme: AppTheme) {
  const { colors, spacing, radii, fontSize, fontWeight } = theme;
  const elevated = {
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  } as const;
  return StyleSheet.create({
    captureLayer: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(10,10,10,0.08)",
    },
    banner: {
      position: "absolute",
      top: 56,
      alignSelf: "center",
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingLeft: spacing.lg,
      paddingRight: spacing.sm,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      ...elevated,
    },
    bannerText: { color: colors.textSecondary, fontSize: fontSize.sm },
    bannerAction: {
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceMuted,
    },
    bannerActionText: {
      color: colors.text,
      fontSize: fontSize.sm,
      fontWeight: fontWeight.semibold,
    },
    highlight: {
      position: "absolute",
      borderWidth: 2,
      borderColor: colors.accent,
      borderRadius: 4,
      backgroundColor: "rgba(200,241,53,0.08)",
    },
    pin: {
      position: "absolute",
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: colors.background,
      ...elevated,
    },
    pinText: { fontSize: fontSize.xs, fontWeight: fontWeight.bold },
    fab: {
      position: "absolute",
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.full,
      borderWidth: StyleSheet.hairlineWidth,
      ...elevated,
    },
    fabText: { fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
    badge: {
      minWidth: 20,
      height: 20,
      paddingHorizontal: 6,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { fontSize: 11, fontWeight: fontWeight.bold },
    sheetWrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
    sheet: {
      margin: spacing.md,
      padding: spacing.lg,
      gap: spacing.md,
      borderRadius: radii.xl,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      ...elevated,
    },
    meta: { color: colors.textSecondary, fontSize: fontSize.xs },
    source: {
      color: colors.textSecondary,
      fontSize: fontSize.xs,
      fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }),
    },
    input: {
      minHeight: 96,
      maxHeight: 200,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      color: colors.text,
      fontSize: fontSize.base,
      textAlignVertical: "top",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
    },
    actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
    button: {
      minHeight: 40,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
    },
    buttonPrimary: { backgroundColor: colors.accent },
    buttonGhost: { backgroundColor: colors.surfaceElevated },
    buttonOutline: { borderWidth: 1, borderColor: colors.border },
    buttonDisabled: { opacity: 0.5 },
    buttonTextPrimary: {
      color: colors.onAccent,
      fontSize: fontSize.sm,
      fontWeight: fontWeight.semibold,
    },
    buttonText: { color: colors.text, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
    error: {
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: "rgba(248,113,113,0.12)",
    },
    errorText: { color: colors.danger, fontSize: fontSize.sm, lineHeight: 20 },
    comment: { color: colors.text, fontSize: fontSize.base, lineHeight: 22 },
    status: {
      alignSelf: "flex-start",
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radii.full,
    },
    statusText: { fontSize: fontSize.xs, fontWeight: fontWeight.semibold },
    notice: {
      position: "absolute",
      alignSelf: "center",
      maxWidth: "90%",
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderRadius: radii.full,
      backgroundColor: colors.surfaceElevated,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      ...elevated,
    },
    noticeText: { color: colors.text, fontSize: fontSize.sm },
  });
}

type Styles = ReturnType<typeof makeStyles>;

function ActionButton(props: {
  readonly styles: Styles;
  readonly label: string;
  readonly variant: "primary" | "ghost" | "outline";
  readonly disabled?: boolean;
  readonly onPress: () => void;
}) {
  const { styles } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled === true }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[
        styles.button,
        props.variant === "primary"
          ? styles.buttonPrimary
          : props.variant === "ghost"
            ? styles.buttonGhost
            : styles.buttonOutline,
        props.disabled ? styles.buttonDisabled : null,
      ]}
    >
      <Text style={props.variant === "primary" ? styles.buttonTextPrimary : styles.buttonText}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const boxStyle = (box: BoundingBox) => ({
  left: box.x - 2,
  top: box.y - 2,
  width: Math.max(box.width, 2) + 4,
  height: Math.max(box.height, 2) + 4,
});

/**
 * Dev-only annotation overlay for Expo apps: a floating button turns on a transparent
 * capture layer; a tap identifies the element (via `testID`/`nativeID` and the dev
 * `data-source` prop), records the Expo Router pathname and its box, and attaches a
 * react-native-view-shot screenshot. Mount it through `AnnotateNativeMount`.
 */
export function AnnotateNativeOverlay(props: AnnotateNativeOverlayProps) {
  const theme = props.theme ?? darkTheme;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { colors } = theme;
  const offset = props.offset ?? { right: 16, bottom: 112 };
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const window = useWindowDimensions();
  const rootRef = useRef<View>(null);

  const [hideChrome, setHideChrome] = useState(false);
  const [probing, setProbing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  const client = useMemo(
    () =>
      createAnnotationClient({
        endpoint: annotationsEndpoint(props.apiUrl),
        ...(props.token ? { token: props.token } : {}),
      }),
    [props.apiUrl, props.token],
  );
  const author = props.author;
  const screenWidth = window.width;

  const machine = useMemo(
    () =>
      overlayMachine.provide({
        actors: {
          saveNote: fromPromise<SaveNoteOutput, SaveNoteInput>(async ({ input, signal }) => {
            let screenshot: string | null = null;
            if (input.attachScreenshot) {
              setHideChrome(true);
              await nextFrame();
              await nextFrame();
              screenshot = await captureNativeScreen(screenWidth);
              setHideChrome(false);
            }
            const annotation = await Effect.runPromise(
              client.create({
                ...input.capture,
                comment: input.comment,
                ...(screenshot ? { screenshot } : {}),
                ...(author ? { author } : {}),
              }),
              { signal },
            );
            return { annotation, screenshotSkipped: input.attachScreenshot && screenshot === null };
          }),
        },
      }),
    [client, author, screenWidth],
  );

  const [snapshot, send] = useMachine(machine, { input: { pathname } });
  const state = snapshot.value;
  const active = state !== "off";
  const inspecting = state === "inspecting";
  const { capture, draft, error, notice, attachScreenshot } = snapshot.context;
  const annotations = useAnnotations(client, pathname, true, snapshot.context.savedCount);

  useEffect(() => {
    send({ type: "ROUTE_CHANGED", pathname });
    setOpenNoteId(null);
  }, [pathname, send]);

  useEffect(() => {
    if (notice === null && problem === null) return;
    const timer = setTimeout(() => {
      send({ type: "DISMISS_NOTICE" });
      setProblem(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [notice, problem, send]);

  const onTap = async (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    setProbing(true);
    setOpenNoteId(null);
    const result = await inspectAtPoint(rootRef.current, pageX, pageY);
    setProbing(false);
    if (!result.ok) {
      setProblem(result.reason);
      return;
    }
    setProblem(null);
    send({
      type: "SELECT",
      capture: {
        surface: "native",
        route: pathnameRef.current,
        locator: result.hit.locator,
        ...(result.hit.source ? { source: result.hit.source } : {}),
        boundingBox: result.hit.boundingBox,
        viewport: { width: window.width, height: window.height, pixelRatio: window.scale },
      },
    });
  };

  if (hideChrome) {
    return (
      <View
        ref={rootRef}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        nativeID={OVERLAY_MARKER}
      />
    );
  }

  const openCount = annotations.notes.filter((note) => note.status === "open").length;
  const openNote = annotations.notes.find((note) => note.id === openNoteId);
  const statusTone = (status: AnnotationStatus) =>
    status === "open"
      ? { backgroundColor: colors.accent, color: colors.onAccent }
      : status === "resolved"
        ? { backgroundColor: colors.success, color: colors.onAccent }
        : { backgroundColor: colors.surfaceMuted, color: colors.textSecondary };

  const message =
    problem ??
    (notice?.kind === "saved"
      ? notice.screenshotSkipped
        ? "Note saved — the screenshot could not be captured."
        : "Note saved."
      : notice?.kind === "route-changed"
        ? "The screen changed, so the unsaved note was discarded."
        : active && annotations.error
          ? `Couldn’t load notes: ${annotations.error}`
          : null);

  return (
    <View
      ref={rootRef}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      nativeID={OVERLAY_MARKER}
    >
      {inspecting ? (
        <View
          style={styles.captureLayer}
          onStartShouldSetResponder={() => true}
          onResponderRelease={(event) => void onTap(event)}
          accessibilityLabel="Tap an element to annotate it"
        />
      ) : null}

      {active
        ? annotations.notes.map((note: Annotation, index) => (
            <Pressable
              key={note.id}
              accessibilityRole="button"
              accessibilityLabel={`Note ${index + 1}: ${statusLabels[note.status]}`}
              onPress={() => setOpenNoteId(note.id === openNoteId ? null : note.id)}
              hitSlop={8}
              style={[
                styles.pin,
                {
                  backgroundColor: statusTone(note.status).backgroundColor,
                  left: Math.min(
                    Math.max(4, note.boundingBox.x + note.boundingBox.width - 13),
                    window.width - 30,
                  ),
                  top: Math.min(Math.max(4, note.boundingBox.y - 13), window.height - 30),
                },
              ]}
            >
              <Text style={[styles.pinText, { color: statusTone(note.status).color }]}>
                {index + 1}
              </Text>
            </Pressable>
          ))
        : null}

      {capture ? (
        <View pointerEvents="none" style={[styles.highlight, boxStyle(capture.boundingBox)]} />
      ) : null}

      {inspecting ? (
        <View style={styles.banner}>
          {probing ? <ActivityIndicator size="small" color={colors.accent} /> : null}
          <Text style={styles.bannerText}>Tap an element to leave a note</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => send({ type: "TOGGLE" })}
            style={styles.bannerAction}
          >
            <Text style={styles.bannerActionText}>Done</Text>
          </Pressable>
        </View>
      ) : null}

      {message ? (
        <View pointerEvents="none" style={[styles.notice, { bottom: offset.bottom + 60 }]}>
          <Text style={styles.noticeText}>{message}</Text>
        </View>
      ) : null}

      {capture === null && !inspecting ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active ? "Stop annotating" : "Annotate this screen"}
          onPress={() => send({ type: "TOGGLE" })}
          style={[
            styles.fab,
            {
              right: offset.right,
              bottom: offset.bottom,
              backgroundColor: active ? colors.accent : colors.surfaceElevated,
              borderColor: active ? colors.accentMuted : colors.border,
            },
          ]}
        >
          <Text style={[styles.fabText, { color: active ? colors.onAccent : colors.text }]}>
            {active ? "Annotating" : "Annotate"}
          </Text>
          {openCount > 0 ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: active ? colors.background : colors.accent },
              ]}
            >
              <Text style={[styles.badgeText, { color: active ? colors.accent : colors.onAccent }]}>
                {openCount}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {capture ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.sheetWrap}
          pointerEvents="box-none"
        >
          <View style={styles.sheet} accessibilityViewIsModal accessibilityLabel="Add a note">
            <Text style={styles.source} numberOfLines={1}>
              {capture.source
                ? truncateMiddle(formatSource(capture.source), 48)
                : capture.locator.testId
                  ? `testID ${capture.locator.testId}`
                  : (capture.locator.component ?? "Element")}
            </Text>
            <TextInput
              autoFocus
              multiline
              editable={state !== "saving"}
              maxLength={AnnotationLimits.commentMaxLength}
              placeholder="What should change here?"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.accent}
              value={draft}
              onChangeText={(text) => send({ type: "EDIT", text })}
              style={styles.input}
            />
            {error ? (
              <View style={styles.error} accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>
                  {error} Check that the api dev server is running and that the app points at your
                  computer’s LAN address, then save again.
                </Text>
              </View>
            ) : null}
            <View style={styles.row}>
              <Text style={styles.meta}>Attach screenshot</Text>
              <Switch
                value={attachScreenshot}
                disabled={state === "saving"}
                onValueChange={(enabled) => send({ type: "SET_SCREENSHOT", enabled })}
                trackColor={{ true: colors.accentMuted, false: colors.surfaceMuted }}
                thumbColor={attachScreenshot ? colors.accent : colors.textSecondary}
              />
            </View>
            <View style={styles.actions}>
              <ActionButton
                styles={styles}
                label="Cancel"
                variant="ghost"
                disabled={state === "saving"}
                onPress={() => send({ type: "CANCEL" })}
              />
              <ActionButton
                styles={styles}
                label={state === "saving" ? "Saving…" : error ? "Retry" : "Save note"}
                variant="primary"
                disabled={state === "saving" || !isDraftSubmittable(draft)}
                onPress={() => send({ type: "SUBMIT" })}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      ) : null}

      {active && capture === null && openNote ? (
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <View style={styles.sheet}>
            <View style={styles.row}>
              <View
                style={[
                  styles.status,
                  { backgroundColor: statusTone(openNote.status).backgroundColor },
                ]}
              >
                <Text style={[styles.statusText, { color: statusTone(openNote.status).color }]}>
                  {statusLabels[openNote.status]}
                </Text>
              </View>
              <Text style={styles.meta}>
                {openNote.author ? `${openNote.author} · ` : ""}
                {relativeTime(openNote.createdAt)}
              </Text>
            </View>
            <Text style={styles.comment}>{openNote.comment}</Text>
            {openNote.source ? (
              <Text style={styles.source} numberOfLines={1}>
                {truncateMiddle(formatSource(openNote.source), 48)}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <ActionButton
                styles={styles}
                label="Close"
                variant="ghost"
                onPress={() => setOpenNoteId(null)}
              />
              {availableActions(openNote.status).map((action) => (
                <ActionButton
                  key={action}
                  styles={styles}
                  label={actionLabels[action]}
                  variant={action === "resolve" ? "primary" : "outline"}
                  onPress={() => {
                    const status = nextStatus(openNote.status, action);
                    if (status) void annotations.setStatus(openNote.id, status);
                  }}
                />
              ))}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export default AnnotateNativeOverlay;
