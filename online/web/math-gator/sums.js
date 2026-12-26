export const OPERATION_OF = { monkey: 'addition', gorilla: 'subtraction', orangutan: 'multiplication', parrot: 'division' };
const LARGEST_OPERAND = 12;

export const randomInt = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
export const pick = list => list[Math.floor(Math.random() * list.length)];

const upToTwelve = Array.from({ length: LARGEST_OPERAND + 1 }, (_, n) => n);
const PRODUCTS = [...new Set(upToTwelve.flatMap(a => upToTwelve.map(b => a * b)))].filter(product => product > 0);

const sum = (a, b) => ({ problem: `${a}+${b}`, answer: a + b, operands: [a, b] });
const difference = (a, b) => ({ problem: `${a}-${b}`, answer: a - b, operands: [a, b] });
const product = (a, b) => ({ problem: `${a}×${b}`, answer: a * b, operands: [a, b] });
const quotient = (a, b) => ({ problem: `${a}÷${b}`, answer: a / b, operands: [a, b] });

export const newTarget = level => (level <= 6 ? randomInt(0, LARGEST_OPERAND) : pick(PRODUCTS));

const ANY_PROBLEM = {
  addition: () => sum(randomInt(0, 12), randomInt(0, 12)),
  subtraction: () => {
    const [a, b] = [randomInt(0, 12), randomInt(0, 12)];
    return difference(Math.max(a, b), Math.min(a, b));
  },
  multiplication: () => product(randomInt(0, 12), randomInt(0, 12)),
  division: () => {
    const divisor = randomInt(1, 12);
    return quotient(divisor * randomInt(0, 12), divisor);
  },
};

const PROBLEMS_EQUAL_TO = {
  addition: target => upToTwelve.filter(a => target - a >= 0 && target - a <= 12).map(a => sum(a, target - a)),
  subtraction: target => upToTwelve.filter(b => target + b <= 12).map(b => difference(target + b, b)),
  multiplication: target => upToTwelve.flatMap(a =>
    upToTwelve.filter(b => b >= a && a * b === target).map(b => product(a, b))),
  division: target => upToTwelve.filter(b => b > 0 && target * b <= 144).map(b => quotient(target * b, b)),
};

export const problemsEqualTo = (operation, target) => PROBLEMS_EQUAL_TO[operation](target);
export const anyProblem = operation => ANY_PROBLEM[operation]();
