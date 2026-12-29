const ACTION = 'https://avendata.com/wp-json/avendata/v1/form/bewerbung'
const SUBMIT_LABELS = new Map([
  ['form-bewerbung-1', 'Send application →'],
  ['form-bewerbung-2', 'Send your application'],
])

function matchesCurrentResumeForm(form, doc) {
  const { id, method, action, enctype } = form.attrs
  const submitLabel = SUBMIT_LABELS.get(id)
  if (!submitLabel || method !== 'post' || action !== ACTION || enctype !== 'multipart/form-data') return false

  const field = (name, type) => {
    const nodes = doc.nodes(node => node.attrs.name === name, form)
    return nodes.length === 1 && nodes[0].tag === 'input' && nodes[0].attrs.type === type ? nodes[0] : null
  }
  const name = field('name', 'text'), email = field('email', 'email')
  const position = field('bewerbung_fuer', 'text'), cv = field('lebenslauf_hochladen', 'file')
  if (!name || !email || !position || !cv || cv.attrs.accept !== '.pdf,.doc,.docx'
    || position.attrs.value || Object.hasOwn(position.attrs, 'readonly') || Object.hasOwn(position.attrs, 'disabled')
    || !Object.hasOwn(name.attrs, 'required') || !Object.hasOwn(email.attrs, 'required')) return false

  const labels = doc.nodes(node => node.tag === 'label', form).map(node => doc.text(node))
  const submit = doc.nodes(node => node.tag === 'button' && node.attrs.type === 'submit', form)
  return labels.includes('Application for') && labels.includes('Upload CV') && submit.length === 1 && doc.text(submit[0]) === submitLabel
}

export const CURRENT_SURFACE = {
  source: 'avendata', companyName: 'AvenDATA', homepageUrl: 'https://avendata.com/', careersUrl: 'https://avendata.com/careers',
  brand: /AvenDATA/i, careersHeading: /careers at avendata/i, intakeKind: 'general-resume-form', intakeEmail: null,
  matchesCurrentResumeForm,
}
