// Bentuk alat, dipakai semua berkas yang menawarkan alat ke otak.
export const S = (description, more = {}) => ({type: 'string', description, ...more});
export const N = description => ({type: 'integer', description});
export const B = description => ({type: 'boolean', description});
export const T = (name, description, properties = {}, required = Object.keys(properties)) => ({name, description, parameters: {type: 'object', properties, required}});
