// Every word the account pages and their e-mails show, in one place: translate the site by editing only this file.
export const text = {
  signIn: {
    title: 'Qué bueno verte',
    lead: 'Entrá para continuar.',
    submit: 'Entrar',
    forgot: '¿Olvidaste tu contraseña?',
    other: '¿Primera vez?',
    otherLink: 'Crear cuenta',
  },
  signUp: {
    title: 'Creá tu cuenta',
    lead: 'Tarda menos de un minuto.',
    submit: 'Crear cuenta',
    other: '¿Ya tenés cuenta?',
    otherLink: 'Entrar',
  },
  fields: {
    name: 'Nombre',
    email: 'Correo',
    password: 'Contraseña',
    newPassword: 'Contraseña nueva',
    currentPassword: 'Contraseña actual',
    code: 'Código',
  },
  google: 'Seguir con Google',
  orEmail: 'o con tu correo',
  googleFailed: 'No pudimos entrar con Google. Probá de nuevo.',
  googleNotLinked:
    'This e-mail already has an account with a password. Sign in with it, confirm your e-mail on /account, then Google works too.',
  wait: 'Un momento…',
  verifyingHuman: 'Verificando que sos una persona…',
  failed: 'Algo salió mal. Probá de nuevo.',
  passwordHint: 'Mínimo 8 caracteres.',
  /** loginfix: inside another site's frame, a browser that keeps no sign-in there */
  framedBlocked:
    'You are signed in, but this browser does not keep the sign-in inside another website. Open the app in its own tab to continue.',
  openNewTab: 'Abrir en otra pestaña',
  /** ownermail: the preview's sign-in and sign-up only — its accounts live in the preview's own database */
  previewAccounts:
    'Vista previa: las cuentas creadas acá son de prueba y quedan solo en la vista previa. La web publicada tiene sus propias cuentas: registrate de nuevo ahí.',
  /** what a wrong, old or over-tried code answers (better-auth's codes) */
  codeErrors: {
    INVALID_OTP: 'Ese código no es correcto. Revisalo y probá de nuevo.',
    OTP_EXPIRED: 'Ese código venció. Pedí uno nuevo.',
    TOO_MANY_ATTEMPTS: 'Demasiados intentos. Pedí un código nuevo.',
  } as Partial<Record<string, string>>,
  verify: {
    title: 'Revisá tu correo',
    lead: (email: string) => `We sent an 8-digit code to ${email}. Enter it to confirm your address.`,
    leadNoEmail: 'Enter your e-mail and the 8-digit code we sent you.',
    submit: 'Confirmar correo',
    done: 'Tu correo está confirmado.',
  },
  resend: {
    send: 'Enviame un código',
    again: 'Enviar otro código',
    wait: (seconds: number) => `New code in ${String(seconds)} s`,
    sent: 'Code sent. It works for 10 minutes.',
  },
  forgot: {
    title: 'Restablecer tu contraseña',
    lead: 'Escribí tu correo y te enviamos un código de 8 dígitos.',
    sendCode: 'Enviar código',
    codeLead: (email: string) =>
      `If ${email} has an account, a code is on its way. Enter it with a new password.`,
    submit: 'Guardar contraseña nueva',
    done: 'Cambiaste la contraseña. Entrá con la nueva.',
    back: 'Volver a entrar',
  },
  account: {
    title: 'Tu cuenta',
    signedInWith: (methods: string) => `Signed in with ${methods}`,
    profile: 'Perfil',
    save: 'Guardar',
    saved: 'Guardado.',
    verified: 'Confirmado',
    unverified: 'Sin confirmar',
    confirmEmail: 'Confirmá tu correo',
    password: 'Contraseña',
    changePassword: 'Cambiar contraseña',
    passwordChanged: 'Contraseña cambiada. Cerramos tu sesión en los otros dispositivos.',
    devices: 'Dispositivos',
    unknownDevice: 'Dispositivo desconocido',
    signOut: 'Salir',
    adminAccess: 'Acceso de administración',
    adminLead: (email: string) => `Confirmá ${email} para abrir las pantallas de administración.`,
    danger: 'Eliminar cuenta',
    dangerLead: 'Esto elimina tu cuenta y cierra tu sesión. No se puede deshacer.',
    deleteConfirm: 'Eliminar mi cuenta',
    deleteFailed: 'No pudimos eliminar tu cuenta. Probá de nuevo o escribinos.',
  },
  email: {
    verifySubject: 'Your confirmation code',
    resetSubject: 'Your password reset code',
    body: (code: string) =>
      `<p>Your code is:</p><p style="font-size:28px;font-weight:600;letter-spacing:6px;font-family:monospace">${code}</p><p>It works for 10 minutes. If you did not ask for it, ignore this e-mail.</p>`,
  },
};
