/** Euclid's Elements, Book I: the 48 propositions (full proofs of I.1, I.4, I.5, I.32, I.47), Heath (1908) from Perseus. */
export const EUCLID_2 = `
[Prop. I.1] On a given finite straight line to construct an equilateral triangle.

Let AB be the given finite straight line.

Thus it is required to construct an equilateral triangle on the straight line AB.

With centre A and distance AB let the circle BCD be described; [Post. 3] again, with centre B and distance BA let the circle ACE be described; [Post. 3] and from the point C, in which the circles cut one another, to the points A, B let the straight lines CA, CB be joined. [Post. 1]

Now, since the point A is the centre of the circle CDB, AC is equal to AB. [Def. 15]

Again, since the point B is the centre of the circle CAE, BC is equal to BA. [Def. 15]

But CA was also proved equal to AB; therefore each of the straight lines CA, CB is equal to AB.

And things which are equal to the same thing are also equal to one another; [C.N. 1] therefore CA is also equal to CB.

Therefore the three straight lines CA, AB, BC are equal to one another.

Therefore the triangle ABC is equilateral; and it has been constructed on the given finite straight line AB.

(Being) what it was required to do.

[Prop. I.2] To place at a given point (as an extremity) a straight line equal to a given straight line.

[Prop. I.3] Given two unequal straight lines, to cut off from the greater a straight line equal to the less.

[Prop. I.4] If two triangles have the two sides equal to two sides respectively, and have the angles contained by the equal straight lines equal, they will also have the base equal to the base, the triangle will be equal to the triangle, and the remaining angles will be equal to the remaining angles respectively, namely those which the equal sides subtend.

Let ABC, DEF be two triangles having the two sides AB, AC equal to the two sides DE, DF respectively, namely AB to DE and AC to DF, and the angle BAC equal to the angle EDF.

I say that the base BC is also equal to the base EF, the triangle ABC will be equal to the triangle DEF, and the remaining angles will be equal to the remaining angles respectively, namely those which the equal sides subtend, that is, the angle ABC to the angle DEF, and the angle ACB to the angle DFE.

For, if the triangle ABC be applied to the triangle DEF, and if the point A be placed on the point D and the straight line AB on DE, then the point B will also coincide with E, because AB is equal to DE.

Again, AB coinciding with DE, the straight line AC will also coincide with DF, because the angle BAC is equal to the angle EDF; hence the point C will also coincide with the point F, because AC is again equal to DF.

But B also coincided with E; hence the base BC will coincide with the base EF.

[For if, when B coincides with E and C with F, the base BC does not coincide with the base EF, two straight lines will enclose a space: which is impossible. Therefore the base BC will coincide with EF] and will be equal to it. [C.N. 4]

Thus the whole triangle ABC will coincide with the whole triangle DEF, and will be equal to it.

And the remaining angles will also coincide with the remaining angles and will be equal to them, the angle ABC to the angle DEF, and the angle ACB to the angle DFE.

Therefore etc.

(Being) what it was required to prove.

[Prop. I.5] In isosceles triangles the angles at the base are equal to one another, and, if the equal straight lines be produced further, the angles under the base will be equal to one another.

Let ABC be an isosceles triangle having the side AB equal to the side AC; and let the straight lines BD, CE be produced further in a straight line with AB, AC. [Post. 2]

I say that the angle ABC is equal to the angle ACB, and the angle CBD to the angle BCE.

Let a point F be taken at random on BD; from AE the greater let AG be cut off equal to AF the less; [I. 3] and let the straight lines FC, GB be joined. [Post. 1]

Then, since AF is equal to AG and AB to AC, the two sides FA, AC are equal to the two sides GA, AB, respectively; and they contain a common angle, the angle FAG. Therefore the base FC is equal to the base GB, and the triangle AFC is equal to the triangle AGB, and the remaining angles will be equal to the remaining angles respectively, namely those which the equal sides subtend, that is, the angle ACF to the angle ABG, and the angle AFC to the angle AGB. [I. 4]

And, since the whole AF is equal to the whole AG, and in these AB is equal to AC, the remainder BF is equal to the remainder CG.

But FC was also proved equal to GB; therefore the two sides BF, FC are equal to the two sides CG, GB respectively; and the angle BFC is equal to the angle CGB, while the base BC is common to them; therefore the triangle BFC is also equal to the triangle CGB, and the remaining angles will be equal to the remaining angles respectively, namely those which the equal sides subtend; therefore the angle FBC is equal to the angle GCB, and the angle BCF to the angle CBG.

Accordingly, since the whole angle ABG was proved equal to the angle ACF, and in these the angle CBG is equal to the angle BCF, the remaining angle ABC is equal to the remaining angle ACB; and they are at the base of the triangle ABC. But the angle FBC was also proved equal to the angle GCB; and they are under the base.

Therefore etc.

Q. E. D.

[Prop. I.6] If in a triangle two angles be equal to one another, the sides which subtend the equal angles will also be equal to one another.

[Prop. I.7] Given two straight lines constructed on a straight line (from its extremities) and meeting in a point, there cannot be constructed on the same straight line (from its extremities), and on the same side of it, two other straight lines meeting in another point and equal to the former two respectively, namely each to that which has the same extremity with it.

[Prop. I.8] If two triangles have the two sides equal to two sides respectively, and have also the base equal to the base, they will also have the angles equal which are contained by the equal straight lines.

[Prop. I.9] To bisect a given rectilineal angle.

[Prop. I.10] To bisect a given finite straight line.

[Prop. I.11] To draw a straight line at right angles to a given straight line from a given point on it.

[Prop. I.12] To a given infinite straight line, from a given point which is not on it, to draw a perpendicular straight line.

[Prop. I.13] If a straight line set up on a straight line make angles, it will make either two right angles or angles equal to two right angles.

[Prop. I.14] If with any straight line, and at a point on it, two straight lines not lying on the same side make the adjacent angles equal to two right angles, the two straight lines will be in a straight line with one another.

[Prop. I.15] If two straight lines cut one another, they make the vertical angles equal to one another.

[Prop. I.16] In any triangle, if one of the sides be produced, the exterior angle is greater than either of the interior and opposite angles.

[Prop. I.17] In any triangle two angles taken together in any manner are less than two right angles.

[Prop. I.18] In any triangle the greater side subtends the greater angle.

[Prop. I.19] In any triangle the greater angle is subtended by the greater side.

[Prop. I.20] In any triangle two sides taken together in any manner are greater than the remaining one.

[Prop. I.21] If on one of the sides of a triangle, from its extremities, there be constructed two straight lines meeting within the triangle, the straight lines so constructed will be less than the remaining two sides of the triangle, but will contain a greater angle.

[Prop. I.22] Out of three straight lines, which are equal to three given straight lines, to construct a triangle: thus it is necessary that two of the straight lines taken together in any manner should be greater than the remaining one. [I. 20]

[Prop. I.23] On a given straight line and at a point on it to construct a rectilineal angle equal to a given rectilineal angle.

[Prop. I.24] If two triangles have the two sides equal to two sides respectively, but have the one of the angles contained by the equal straight lines greater than the other, they will also have the base greater than the base.

[Prop. I.25] If two triangles have the two sides equal to two sides respectively, but have the base greater than the base, they will also have the one of the angles contained by the equal straight lines greater than the other.

[Prop. I.26] If two triangles have the two angles equal to two angles respectively, and one side equal to one side, namely, either the side adjoining the equal angles, or that subtending one of the equal angles, they will also have the remaining sides equal to the remaining sides and the remaining angle to the remaining angle.

[Prop. I.27] If a straight line falling on two straight lines make the alternate angles equal to one another, the straight lines will be parallel to one another.

[Prop. I.28] If a straight line falling on two straight lines make the exterior angle equal to the interior and opposite angle on the same side, or the interior angles on the same side equal to two right angles, the straight lines will be parallel to one another.

[Prop. I.29] A straight line falling on parallel straight lines makes the alternate angles equal to one another, the exterior angle equal to the interior and opposite angle, and the interior angles on the same side equal to two right angles.

[Prop. I.30] Straight lines parallel to the same straight line are also parallel to one another.

[Prop. I.31] Through a given point to draw a straight line parallel to a given straight line.

[Prop. I.32] In any triangle, if one of the sides be produced, the exterior angle is equal to the two interior and opposite angles, and the three interior angles of the triangle are equal to two right angles.

Let ABC be a triangle, and let one side of it BC be produced to D;

I say that the exterior angle ACD is equal to the two interior and opposite angles CAB, ABC, and the three interior angles of the triangle ABC, BCA, CAB are equal to two right angles.

For let CE be drawn through the point C parallel to the straight line AB. [I. 31]

Then, since AB is parallel to CE, and AC has fallen upon them, the alternate angles BAC, ACE are equal to one another. [I. 29]

Again, since AB is parallel to CE, and the straight line BD has fallen upon them, the exterior angle ECD is equal to the interior and opposite angle ABC. [I. 29]

But the angle ACE was also proved equal to the angle BAC; therefore the whole angle ACD is equal to the two interior and opposite angles BAC, ABC.

Let the angle ACB be added to each; therefore the angles ACD, ACB are equal to the three angles ABC, BCA, CAB.

But the angles ACD, ACB are equal to two right angles; [I. 13] therefore the angles ABC, BCA, CAB are also equal to two right angles.

Therefore etc.

Q. E. D.

[Prop. I.33] The straight lines joining equal and parallel straight lines (at the extremities which are) in the same directions (respectively) are themselves also equal and parallel.

[Prop. I.34] In parallelogrammic areas the opposite sides and angles are equal to one another, and the diameter bisects the areas.

[Prop. I.35] Parallelograms which are on the same base and in the same parallels are equal to one another.

[Prop. I.36] Parallelograms which are on equal bases and in the same parallels are equal to one another.

[Prop. I.37] Triangles which are on the same base and in the same parallels are equal to one another.

[Prop. I.38] Triangles which are on equal bases and in the same parallels are equal to one another.

[Prop. I.39] Equal triangles which are on the same base and on the same side are also in the same parallels.

[Prop. I.40] Equal triangles which are on equal bases and on the same side are also in the same parallels.

[Prop. I.41] If a parallelogram have the same base with a triangle and be in the same parallels, the parallelogram is double of the triangle.

[Prop. I.42] To construct, in a given rectilineal angle, a parallelogram equal to a given triangle.

[Prop. I.43] In any parallelogram the complements of the parallelograms about the diameter are equal to one another.

[Prop. I.44] To a given straight line to apply, in a given rectilineal angle, a parallelogram equal to a given triangle.

[Prop. I.45] To construct, in a given rectilineal angle, a parallelogram equal to a given rectilineal figure.

[Prop. I.46] On a given straight line to describe a square.

[Prop. I.47] In right-angled triangles the square on the side subtending the right angle is equal to the squares on the sides containing the right angle.

Let ABC be a right-angled triangle having the angle BAC right;

I say that the square on BC is equal to the squares on BA, AC.

For let there be described on BC the square BDEC, and on BA, AC the squares GB, HC; [I. 46] through A let AL be drawn parallel to either BD or CE, and let AD, FC be joined.

Then, since each of the angles BAC, BAG is right, it follows that with a straight line BA, and at the point A on it, the two straight lines AC, AG not lying on the same side make the adjacent angles equal to two right angles; therefore CA is in a straight line with AG. [I. 14]

For the same reason BA is also in a straight line with AH.

And, since the angle DBC is equal to the angle FBA: for each is right: let the angle ABC be added to each; therefore the whole angle DBA is equal to the whole angle FBC. [C.N. 2]

And, since DB is equal to BC, and FB to BA, the two sides AB, BD are equal to the two sides FB, BC respectively, and the angle ABD is equal to the angle FBC; therefore the base AD is equal to the base FC, and the triangle ABD is equal to the triangle FBC. [I. 4]

Now the parallelogram BL is double of the triangle ABD, for they have the same base BD and are in the same parallels BD, AL. [I. 41]

And the square GB is double of the triangle FBC, for they again have the same base FB and are in the same parallels FB, GC. [I. 41]

[But the doubles of equals are equal to one another.] Therefore the parallelogram BL is also equal to the square GB.

Similarly, if AE, BK be joined, the parallelogram CL can also be proved equal to the square HC; therefore the whole square BDEC is equal to the two squares GB, HC. [C.N. 2]

And the square BDEC is described on BC, and the squares GB, HC on BA, AC.

Therefore the square on the side BC is equal to the squares on the sides BA, AC.

Therefore etc.

Q. E. D.

[Prop. I.48] If in a triangle the square on one of the sides be equal to the squares on the remaining two sides of the triangle, the angle contained by the remaining two sides of the triangle is right.
`
