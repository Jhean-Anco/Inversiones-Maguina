import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { personas, personasContactos, trabajadores, usuarios, usuariosRoles } from "@magina/database";
import { crearAdministrador } from "./crear-administrador";
import { ContextoPostgres } from "../pruebas/contexto-postgres";

let contexto: ContextoPostgres | undefined;
after(async () => { if (contexto) await contexto.cerrar(); });

test("crear administrador valida entradas, crea la cuenta y bloquea duplicados", async () => {
  contexto = await ContextoPostgres.crear();
  const correo = `qa-admin-${contexto.sufijo.toLowerCase()}@example.invalid`;
  const nombreUsuario = `qa_admin_${contexto.sufijo.toLowerCase()}`;
  const digitos = contexto.sufijo.replace(/[A-F]/g, (letra) => String(letra.charCodeAt(0) - 55));
  const documento = `1${digitos.slice(0, 7)}`;
  const base = {
    Nombres: "Administradora QA",
    "Apellido paterno": "Prueba",
    "Apellido materno (opcional)": "",
    "Número de documento": documento,
    "Nombre de usuario": nombreUsuario,
    "Correo electrónico": correo.toUpperCase(),
  };

  const interacciones = (confirmacion: string) => ({
    input: async (opciones: { message: string; validate?: (valor: string) => unknown }) => {
      const valor = base[opciones.message as keyof typeof base] ?? "";
      if (opciones.validate) {
        const invalidos: Record<string, string[]> = {
          Nombres: [" "],
          "Apellido paterno": [" "],
          "Número de documento": ["", "ABC12345", "1234567", "123456789"],
          "Nombre de usuario": ["ab"],
          "Correo electrónico": ["correo-inválido"],
        };
        for (const invalido of invalidos[opciones.message] ?? []) {
          assert.notEqual(opciones.validate(invalido), true, `Se aceptó ${opciones.message}: ${invalido}`);
        }
        assert.equal(opciones.validate(valor), true, `Validación incorrecta: ${opciones.message}`);
      }
      return valor;
    },
    password: async (opciones: { message: string; validate?: (valor: string) => unknown }) => {
      const valor = opciones.message.startsWith("Contraseña") ? "UnaClaveSegura-2026!" : confirmacion;
      if (opciones.validate) {
        assert.notEqual(opciones.validate("corta"), true);
        assert.equal(opciones.validate(valor), true);
      }
      return valor;
    },
    select: async (opciones: { choices: Array<{ value: string; name: string }> }) =>
      opciones.choices.find((opcion) => opcion.name.startsWith("01"))!.value,
  }) as unknown as NonNullable<Parameters<typeof crearAdministrador>[0]>;

  const [sinAdministrador] = await contexto.sql.unsafe<{ total: string }[]>(
    "SELECT count(*) AS total FROM usuarios_roles ur INNER JOIN roles r ON r.id = ur.rol_id WHERE r.codigo = 'ADMINISTRADOR'",
  );
  assert.equal(Number(sinAdministrador!.total), 0, "La BD desechable debe iniciar sin administrador.");

  await assert.rejects(crearAdministrador(interacciones("OtraClaveSegura-2026!")), /contraseñas no coinciden/);
  await crearAdministrador(interacciones("UnaClaveSegura-2026!"));

  const [creado] = await contexto.sql.unsafe<{ id: string; persona_id: string; correo: string; nombre_usuario: string; hash: string }[]>(
    "SELECT u.id, u.trabajador_id AS persona_id, u.correo, u.nombre_usuario, u.contrasena_hash AS hash FROM usuarios u WHERE lower(u.correo) = lower($1)",
    [correo],
  );
  assert.ok(creado);
  assert.equal(creado.correo, correo.toLocaleLowerCase("es-PE"));
  assert.equal(creado.nombre_usuario, nombreUsuario);
  assert.notEqual(creado.hash, "UnaClaveSegura-2026!");
  const [persona] = await contexto.sql.unsafe<{ tipo_documento: string; numero_documento: string; nombres: string; apellido_materno: string | null }[]>(
    "SELECT td.codigo AS tipo_documento, p.numero_documento, p.nombres, p.apellido_materno FROM personas p INNER JOIN tipos_documento td ON td.id=p.tipo_documento_id WHERE p.id=$1",
    [creado.persona_id],
  );
  assert.ok(persona);
  assert.equal(persona.numero_documento, documento);
  assert.equal(persona.nombres, base.Nombres);
  assert.equal(persona.apellido_materno, null);

  // Retirar el rol permite alcanzar la validación de usuario/correo duplicado.
  await contexto.db.delete(usuariosRoles).where(eq(usuariosRoles.usuarioId, creado.id));
  await assert.rejects(crearAdministrador(interacciones("UnaClaveSegura-2026!")), /usuario o correo ya está registrado/);
  await contexto.db.delete(usuarios).where(eq(usuarios.id, creado.id));
  await contexto.db.delete(trabajadores).where(eq(trabajadores.personaId, creado.persona_id));
  await contexto.db.delete(personasContactos).where(eq(personasContactos.personaId, creado.persona_id));
  await contexto.db.delete(personas).where(eq(personas.id, creado.persona_id));

  const personaUsuario = await contexto.crearPersonaNatural();
  await contexto.sql.unsafe(
    "INSERT INTO trabajadores (persona_id, fecha_ingreso) VALUES ($1, '2024-01-01')", [personaUsuario.id],
  );
  const [usuario] = await contexto.sql.unsafe<{ id: string }[]>(
    "INSERT INTO usuarios (trabajador_id, nombre_usuario, correo, contrasena_hash, activo, requiere_cambio_contrasena) VALUES ($1, $2, $3, 'x', true, false) RETURNING id",
    [personaUsuario.id, `qa_existente_${contexto.sufijo.toLowerCase()}`, `qa-existente-${contexto.sufijo.toLowerCase()}@example.invalid`],
  );
  const [rolAdmin] = await contexto.sql.unsafe<{ id: string }[]>("SELECT id FROM roles WHERE codigo='ADMINISTRADOR' LIMIT 1");
  await contexto.sql.unsafe("INSERT INTO usuarios_roles (usuario_id, rol_id) VALUES ($1, $2)", [usuario!.id, rolAdmin!.id]);
  await assert.rejects(crearAdministrador(interacciones("UnaClaveSegura-2026!")), /Ya existe una cuenta con el rol Administrador/);
  await contexto.sql.unsafe("DELETE FROM usuarios_roles WHERE usuario_id=$1", [usuario!.id]);
  await contexto.sql.unsafe("DELETE FROM usuarios WHERE id=$1", [usuario!.id]);
  await contexto.sql.unsafe("DELETE FROM trabajadores WHERE persona_id=$1", [personaUsuario.id]);
  // The context owns and removes this person.
});
