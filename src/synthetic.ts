import {
  DEMO_ORG,
  newInspection,
  newObservation,
  type Inspection,
} from "./domain";
export function syntheticInspection(uuid: () => string): Inspection {
  const i = newInspection(uuid(), DEMO_ORG);
  const o = newObservation(uuid(), {
    area: "Plant room",
    room: "Ground floor",
    asset: "Pump P-01",
  });
  o.text =
    "Synthetic example: paint discolouration visible on the pump housing. No dimensions or condition rating recorded.";
  o.evidence = [
    {
      id: uuid(),
      kind: "photo",
      originalUri: "",
      aiUri: null,
      capturedAt: i.createdAt,
      location: { latitude: -27.4698, longitude: 153.0251, accuracy: 12 },
      durationSeconds: 0,
      mimeType: "image/jpeg",
      originalPath: null,
      aiPath: null,
      sha256: "",
      width: 0,
      height: 0,
      synthetic: true,
    },
  ];
  return {
    ...i,
    customer: "Synthetic customer",
    site: "Demo facility · Brisbane",
    template: "industrial",
    templateConfiguration: {
      ...i.templateConfiguration,
      name: "Industrial asset inspection",
    },
    description:
      "Demonstration data only. Not a real inspection or engineering finding.",
    observations: [o],
    synthetic: true,
  };
}
