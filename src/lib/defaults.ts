import type { OrgSettings } from "@/db/schema";

export const DEFAULT_RULES_EN = `SignSaleTrack Walker Rules — please read before every deal week

1. Be on time. Check in at the store by your shift start. If you're running late or can't make it, contact your manager BEFORE your shift.
2. Check in with this link only. Take the photos live: the paper sign-in sheet inside the store, and your signs. Keep location turned on.
3. Never leave your signs unattended. Stay at the location assigned by the store/consultant for your whole shift.
4. Stand and be visible. No chairs, no sitting on curbs or cars. Keep signs facing traffic and wave/hold them actively.
5. No phones while waving except to check in, tap "I'm on site" once an hour, and clock out.
6. Dress appropriately: shirt on at all times, closed-toe shoes, weather-appropriate clothing. No offensive clothing.
7. Be respectful to customers, store staff and the public. No smoking, vaping, alcohol or drugs on the job.
8. Stay safe: stay on the sidewalk/property, never step into traffic, and follow store and local rules.
9. Clock out with this link at the end of your shift and photograph the paper sign-out sheet.
10. Hours are based on your check-in and clock-out times. False check-ins, photos or locations mean removal and no pay for that shift.`;

export const DEFAULT_RULES_ES = `Reglas para Walkers de SignSaleTrack — léalas antes de cada semana de trabajo

1. Sea puntual. Regístrese en la tienda a la hora de inicio. Si va a llegar tarde o no puede asistir, avise a su gerente ANTES de su turno.
2. Regístrese solo con este enlace. Tome las fotos en el momento: la hoja de registro en papel dentro de la tienda y sus letreros. Mantenga la ubicación activada.
3. Nunca deje sus letreros sin supervisión. Permanezca en el lugar asignado por la tienda/consultor durante todo su turno.
4. Manténgase de pie y visible. Sin sillas, sin sentarse en banquetas o autos. Mantenga los letreros hacia el tráfico y muévalos activamente.
5. No use el teléfono mientras trabaja, excepto para registrarse, tocar "Estoy en el sitio" una vez por hora y registrar su salida.
6. Vístase apropiadamente: camisa puesta en todo momento, zapatos cerrados, ropa adecuada al clima. Nada de ropa ofensiva.
7. Sea respetuoso con los clientes, el personal de la tienda y el público. No fumar, vapear, alcohol ni drogas en el trabajo.
8. Manténgase seguro: quédese en la banqueta/propiedad, nunca entre al tráfico y siga las reglas de la tienda y locales.
9. Registre su salida con este enlace al final del turno y fotografíe la hoja de salida en papel.
10. Las horas se basan en sus horas de entrada y salida. Registros, fotos o ubicaciones falsas significan baja y sin pago por ese turno.`;

export const DEFAULT_CA_CONSENT_EN = `Privacy notice (Canada): To verify your attendance, SignSaleTrack collects your name, the photos you take at check-in and clock-out, and your device location while you are checked in. This information is used only to verify shifts and calculate hours, is shared with your managers and the consultant for this sale, and is deleted after 6 months. Tap "I agree" to consent.`;

export const DEFAULT_CA_CONSENT_ES = `Aviso de privacidad (Canadá): Para verificar su asistencia, SignSaleTrack recopila su nombre, las fotos que toma al registrarse y al salir, y la ubicación de su dispositivo mientras está registrado. Esta información se usa solo para verificar turnos y calcular horas, se comparte con sus gerentes y el consultor de esta venta, y se elimina después de 6 meses. Toque "Acepto" para dar su consentimiento.`;

export const DEFAULT_SETTINGS: OrgSettings = {
  noShowMinutes: 30,
  longShiftHours: 6,
  geofenceMeters: 800,
  pingIntervalMinutes: 60,
  liquidatorHistoryDays: 14,
  shiftRulesEn: DEFAULT_RULES_EN,
  shiftRulesEs: DEFAULT_RULES_ES,
  canadaConsentEn: DEFAULT_CA_CONSENT_EN,
  canadaConsentEs: DEFAULT_CA_CONSENT_ES,
  smsEnabled: false,
};

export const DEFAULT_RM_PREFS = {
  checkin_submitted: "email",
  checkin_rejected: "none",
  checkin_approved: "none",
  clock_out: "email",
  no_show: "email",
  long_shift: "email",
  flagged: "email",
} as const;

export const DEFAULT_OWNER_PREFS = {
  checkin_submitted: "none",
  checkin_rejected: "none",
  checkin_approved: "none",
  clock_out: "none",
  no_show: "none",
  long_shift: "none",
  flagged: "none",
} as const;

/**
 * Locked contractor acknowledgment shown under the walker rules for every org.
 * Not editable in Settings; walkers must tick it before they can check in.
 */
export const CONTRACTOR_CLAUSE_EN =
  "By signing in, you acknowledge that you are not a representative of any store or company, but a private contractor.";
export const CONTRACTOR_CLAUSE_ES =
  "Al registrarse, usted reconoce que no es representante de ninguna tienda ni empresa, sino un contratista privado.";
