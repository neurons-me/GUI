// meTree (src/gui/Layout/BranchPanes/meTree.ts): the identity tree read from .me and written as me.<path>(value)
// (Declarative-Branches.md §8, step 1). Pure: what the kernel returned becomes children; a write is shown as .me code.
import assert from 'node:assert/strict';
import { PROFILE_FIELDS, contactHandleError, meAt, meChildren, meCode, meExpression, meSegment, meWriteCode, visibilityLine } from '../src/gui/Layout/BranchPanes/meTree';

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n += 1; };

// children: what the kernel returned, in a stable order; a leaf or nothing has none
const contacts = { pablo: { name: 'Pablo', handle: 'pablo.cleaker.me' }, ana: { name: 'Ana', handle: 'ana.cleaker.me' } };
eq(meChildren(contacts).map((c) => [c.id, c.branch]), [['ana', true], ['pablo', true]], 'children sorted by segment, each a branch');
eq(meChildren({ name: 'Ana', email: 'a@b.co' }).map((c) => [c.id, c.branch]), [['email', false], ['name', false]], 'scalar children are leaves');
eq(meChildren(undefined), [], 'nothing read (a path never written, or closed): no children');
eq(meChildren('Ana'), [], 'a leaf has no children');
eq(meChildren(['a', 'b']), [], 'an array is a value, not a branch of named children');

// the value at a walk
eq(meAt(contacts, ['ana', 'handle']), 'ana.cleaker.me', 'a leaf under the branch');
eq(meAt(contacts, ['nobody', 'handle']), undefined, 'a missing step: undefined, never a throw');
eq(meAt('x', ['a']), undefined, 'walking into a leaf: undefined');

// the write as .me code, the expression a session write takes
eq(meCode(['profile', 'email']), 'me.profile.email', 'identifiers with dots');
eq(meCode(['contacts', 'ana-l', 'name']), 'me.contacts["ana-l"].name', 'a segment that is not an identifier goes in brackets');
eq(meWriteCode(['profile', 'email'], 'ana@example.com'), 'me.profile.email("ana@example.com")', 'the write the person reads before saving');
eq(meWriteCode(['profile', 'phone'], 'say "hi"'), 'me.profile.phone("say \\"hi\\"")', 'the value is JSON, quotes escaped');
eq(meExpression(['contacts', 'ana', 'handle']), 'contacts.ana.handle', 'the session write takes the dotted path');

// a new child's segment from a typed name
eq(meSegment('Ana López'), 'ana_lopez', 'accents folded, spaces to _');
eq(meSegment('Ana', ['ana']), 'ana_2', 'a taken segment is not reused');
eq(meSegment('Ana', ['ana', 'ana_2']), 'ana_3', 'nor the next one');
eq(meSegment('3D studio'), '_3d_studio', 'never starts with a digit (a bare number is an index in .me)');
eq(meSegment('  ***  '), 'item', 'nothing usable: a neutral segment');

// Profile keeps its schema; each kind keeps its validation
eq(PROFILE_FIELDS.map((f) => f.id), ['name', 'email', 'phone'], 'profile.name / profile.email / profile.phone, as the session already writes them');
const email = PROFILE_FIELDS.find((f) => f.id === 'email')!;
eq(email.validate!('ana@example.com'), null, 'an email is accepted');
eq(typeof email.validate!('ana@'), 'string', 'a broken email is refused with a reason');
eq(email.validate!(''), null, 'an empty value clears the field (no format to check)');
const phone = PROFILE_FIELDS.find((f) => f.id === 'phone')!;
eq(phone.validate!('+52 (55) 1234-5678'), null, 'a phone with + ( ) - and spaces');
eq(typeof phone.validate!('call me'), 'string', 'words are not a phone');
eq(contactHandleError('ana.cleaker.me'), null, 'a contact is a namespace');
eq(typeof contactHandleError('ana'), 'string', 'a bare name is not a namespace');

// visibility is said in words, declared with the branch
eq(visibilityLine('public', 'localhost', 'contacts'), 'Public: anyone who reads localhost can read contacts.', 'who can read it, stated');

console.log(`meTree: ${n} checks passed`);
