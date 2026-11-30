import { ordenesListadoClasses } from "../../../pages/ordenes-servicio-page/ordenes-tabla-classes";

const campoBase = "box-border h-[46px] w-full rounded-[10px] border border-[#c5d1db] bg-white px-3.5 text-sm text-[#142b42] outline-none transition-[border-color,box-shadow] duration-150 focus:border-[#2878b9] focus:shadow-[0_0_0_3px_#2878b933]";

export const catalogAdminClasses = {
  ...ordenesListadoClasses,
  tableScroll: "listado-maestro-tabla-scroll min-w-0 overflow-x-auto",
  shell: "catalog-admin-shell block min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain p-0",
  transition: "block h-auto min-h-full w-full overflow-visible",
  page: "flex min-h-0 w-full min-w-0 flex-1 flex-col gap-5 box-border text-[#142b42]",
  selectField: "relative flex h-[46px] min-w-[190px] items-center rounded-[10px] border border-[#c5d1db] bg-white text-[#52697d] transition-[border-color,box-shadow] duration-150 focus-within:border-[#2878b9] focus-within:shadow-[0_0_0_3px_#2878b933] [&_select]:h-full [&_select]:w-full [&_select]:cursor-pointer [&_select]:appearance-none [&_select]:rounded-[10px] [&_select]:border-0 [&_select]:bg-transparent [&_select]:pl-3.5 [&_select]:pr-10 [&_select]:text-sm [&_select]:text-[#142b42] [&_select]:outline-none [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:right-3 [&_svg]:h-4 [&_svg]:w-4",
  toolbar: "flex w-full min-w-0 flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center",
  selectLinea: "relative flex h-[46px] w-[148px] shrink-0 items-center rounded-xl border border-[#c5d1db] bg-white text-[#52697d] transition-[border-color,box-shadow] duration-150 focus-within:border-[#2878b9] focus-within:shadow-[0_0_0_3px_#2878b933] sm:w-[200px] [&_select]:h-full [&_select]:w-full [&_select]:cursor-pointer [&_select]:appearance-none [&_select]:rounded-xl [&_select]:border-0 [&_select]:bg-transparent [&_select]:pl-3 [&_select]:pr-9 [&_select]:text-sm [&_select]:font-semibold [&_select]:text-[#142b42] [&_select]:outline-none [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:right-3 [&_svg]:h-4 [&_svg]:w-4",
  selectLineaCompleta: "w-full lg:w-[220px] lg:min-w-0 lg:shrink-0",
  name: "mx-auto block max-w-[360px] truncate text-sm font-semibold text-[#142b42]",
  usage: "mx-auto flex w-fit flex-wrap justify-center gap-[5px]",
  statusActive: "border-[#b3d8c4] bg-[#e4f3ec] text-[#1b5e40]",
  dotActive: "bg-[#1b5e40]",
  statusInactive: "border-[#dbe3e9] bg-[#f3f6f9] text-[#52697d]",
  dotInactive: "bg-[#52697d]",
  input: campoBase,
  selectWrap: "relative flex items-center text-[#52697d] [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:right-3 [&_svg]:h-4 [&_svg]:w-4",
  select: `${campoBase} cursor-pointer appearance-none pr-10`,
  formulario: "grid gap-[18px]",
  campo: "grid min-w-0 gap-1.5 text-[13px] font-semibold text-[#3d566e] [&_b]:text-[#c91f32]",
  inputError: "!border-[#c91f32] focus:!shadow-[0_0_0_3px_#c91f3226]",
  ayudaFila: "flex items-start justify-between gap-3 text-[11px] font-medium text-[#6d8093]",
  ayudaError: "text-[#9b2c2c]",
  datosActuales: "m-0 grid grid-cols-2 gap-3 rounded-xl border border-[#dbe3e9] bg-[#f8fafc] p-3.5 [&_div]:grid [&_div]:min-w-0 [&_div]:gap-1 [&_dt]:text-[11px] [&_dt]:font-bold [&_dt]:uppercase [&_dt]:tracking-[.06em] [&_dt]:text-[#52697d] [&_dd]:m-0 [&_dd]:truncate [&_dd]:text-sm [&_dd]:font-semibold [&_dd]:text-[#142b42]",
  avisoCambios: "inline-flex h-[26px] w-fit items-center gap-1.5 rounded-full border border-[#f0dbb1] bg-[#fff7e8] px-2.5 text-[11px] font-semibold text-[#8a5a00]",
  pieAcciones: "flex w-full flex-row justify-end gap-2.5",
  dialogIcon: "grid size-11 place-items-center rounded-xl bg-[#eef4fa] text-[#0b2545] [&_svg]:size-5 [&_svg]:fill-none [&_svg]:stroke-current [&_svg]:stroke-[1.7]",
};
