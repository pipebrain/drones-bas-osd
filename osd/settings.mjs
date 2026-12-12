// Numeric values follow the Configurator timer and units selectors.
export const sources = ['On time', 'Total armed time', 'Last armed time', 'On / armed time'];
export const precisions = ['Seconds', 'Hundredths', 'Tenths'];
export const units = ['Imperial', 'Metric', 'British'];
export const warningLabels = {capacity:'Over capacity', low:'Low battery', critical:'Land now'};

export function defaultSettings() {
  return {
    units:1, altitude:100, capacity:2200,
    timers:[{src:0, precision:0, alarm:10},{src:1, precision:0, alarm:10}],
    warnings:{low:false,critical:false,capacity:true}
  };
}

export function validateSettings(input) {
  const integer = (n,max) => Number.isInteger(n) && n>=0 && n<=max;
  if (!integer(input?.units,2) || !integer(input.altitude,10000) || !integer(input.capacity,20000)
    || !Array.isArray(input.timers) || input.timers.length !== 2
    || ![0,1].every(i=>{
      const timer = input.timers[i];
      return integer(timer?.src,3) && integer(timer.precision,2) && integer(timer.alarm,255);
    }) || !Object.keys(warningLabels).every(key=>typeof input.warnings?.[key] === 'boolean')) {
    throw new Error('Invalid units, timers or alarms.');
  }
  const {units, altitude, capacity, warnings} = input;
  return {units,altitude,capacity,
    timers:input.timers.map(({src,precision,alarm})=>({src,precision,alarm})),
    warnings:{low:warnings.low,critical:warnings.critical,capacity:warnings.capacity}};
}

export function timerWord({src,precision,alarm}) {
  return src | (precision << 4) | (alarm << 8);
}

export function sized(field,settings) {
  if (field.timer === undefined) return field;
  const precision = settings.timers[field.timer].precision;
  return {...field,width:[6,9,8][precision]};
}
