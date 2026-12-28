// React Native's dev-only element inspector hit-test (the "Toggle Element Inspector"
// dev menu item uses it). It ships untyped under react-native/src/private; this declares
// only what `inspector.ts` reads, and that file still probes every field at runtime.
declare module "react-native/src/private/devsupport/devmenu/elementinspector/getInspectorDataForViewAtPoint" {
  export interface TouchedViewData {
    readonly hierarchy: ReadonlyArray<unknown>;
    readonly frame: {
      readonly left: number;
      readonly top: number;
      readonly width: number;
      readonly height: number;
    };
    readonly closestPublicInstance?: unknown;
  }

  export default function getInspectorDataForViewAtPoint(
    inspectedView: unknown,
    locationX: number,
    locationY: number,
    callback: (viewData: TouchedViewData) => boolean,
  ): void;
}
