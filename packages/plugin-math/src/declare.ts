import type { ParseMethod } from '@mathjax/src/js/input/tex/Types.js';
import { Configuration } from '@mathjax/src/js/input/tex/Configuration.js';
import { CommandMap } from '@mathjax/src/js/input/tex/TokenMap.js';
import { MathtoolsMethods } from '@mathjax/src/js/input/tex/mathtools/MathtoolsMethods.js';
import { NewcommandUtil } from '@mathjax/src/js/input/tex/newcommand/NewcommandUtil.js';

/** `\DeclarePairedDelimiter`, and with `extended` its `X` and `XPP` variants. */
const declareDelimiter: ParseMethod = (parser, token, extended = false, surrounded = false) => {
  const name = token as string;
  const argument = () => parser.GetArgument(name);
  const cs = NewcommandUtil.GetCsNameArgument(parser, name);
  const count = extended ? NewcommandUtil.GetArgCount(parser, name) : 1;
  const pre = surrounded ? argument() : '';
  const open = argument();
  const close = argument();
  const post = surrounded ? argument() : '';
  const body = extended ? argument() : '#1';
  const args = [open, close, body, count, pre, post];
  NewcommandUtil.addMacro(parser, cs, MathtoolsMethods.PairedDelimiters, args);
  parser.Push(parser.itemFactory.create('null'));
};

const makeAboxedCommand: ParseMethod = (parser, token) => {
  const name = token as string;
  const star = parser.GetStar();
  const cs = NewcommandUtil.GetCSname(parser, name);
  const box = NewcommandUtil.GetCSname(parser, `${name}\\${cs}`);
  NewcommandUtil.addMacro(parser, cs, MathtoolsMethods.Aboxed, [box, star]);
  parser.Push(parser.itemFactory.create('null'));
};

/**
 * The declarations of `mathtools`, but replacing what has the same name, as `\newcommand`
 * does. The originals reject a name in use, which fails here in two ways: a formula is
 * converted again when it is edited or its note opens, and packages that the user did not
 * choose already have `\abs`, `\norm` and `\set`.
 */
const macros = new CommandMap('markmap-declare-macros', {
  DeclarePairedDelimiter: declareDelimiter,
  DeclarePairedDelimiterX: [declareDelimiter, true],
  DeclarePairedDelimiterXPP: [declareDelimiter, true, true],
  MakeAboxedCommand: makeAboxedCommand,
  newtagform: [MathtoolsMethods.NewTagForm, true],
});

/** Name of the TeX package. Its priority puts it before `mathtools`. */
export const DECLARE_PACKAGE = Configuration.create('markmap-declare', {
  handler: { macro: [macros.name] },
  priority: 1,
}).name;
